export type NodeId = number;

/** Per-move data stored in the tree. */
export interface NodeData {
  /** Long-algebraic move, castling as the king moving two squares. */
  readonly uci: string;
  readonly san: string;
  /** Position after the move. */
  readonly fen: string;
  /** Repetition key of that position. */
  readonly key: string;
}

export interface TreeNode extends NodeData {
  readonly id: NodeId;
  readonly parent: TreeNode | undefined;
  /** Distance from the root (the root is 0). */
  readonly ply: number;
  /** First child is the main line; the others are variations, in order. */
  readonly children: readonly TreeNode[];
  comments: string[];
  /** Comments placed before the move in PGN. */
  startingComments: string[];
  /** Numeric annotation glyphs ($1 = !, $2 = ?, ...). */
  nags: number[];
}

interface MutableNode extends Omit<TreeNode, 'children'> {
  children: MutableNode[];
}

/** A game with variations. The root stands for the starting position and carries no move. */
export class MoveTree {
  readonly root: TreeNode;
  private readonly index = new Map<NodeId, MutableNode>();
  private nextId = 1;

  constructor(rootFen: string, rootKey: string) {
    const root: MutableNode = {
      id: 0,
      parent: undefined,
      ply: 0,
      children: [],
      uci: '',
      san: '',
      fen: rootFen,
      key: rootKey,
      comments: [],
      startingComments: [],
      nags: [],
    };
    this.root = root;
    this.index.set(0, root);
  }

  get size(): number {
    return this.index.size - 1;
  }

  get(id: NodeId): TreeNode | undefined {
    return this.index.get(id);
  }

  /** Adds a move under `parent`, or returns the existing child with the same move. */
  add(parent: TreeNode, data: NodeData): { node: TreeNode; created: boolean } {
    const host = this.mutable(parent);
    const existing = host.children.find((child) => child.uci === data.uci);
    if (existing) return { node: existing, created: false };
    const node: MutableNode = {
      ...data,
      id: this.nextId++,
      parent: host,
      ply: host.ply + 1,
      children: [],
      comments: [],
      startingComments: [],
      nags: [],
    };
    host.children.push(node);
    this.index.set(node.id, node);
    return { node, created: true };
  }

  /** Removes a node and everything below it. The root cannot be removed. */
  remove(node: TreeNode): void {
    const target = this.mutable(node);
    const parent = target.parent as MutableNode | undefined;
    if (!parent) throw new Error('The root of a move tree cannot be removed');
    parent.children = parent.children.filter((child) => child !== target);
    const stack: MutableNode[] = [target];
    for (let n = stack.pop(); n; n = stack.pop()) {
      this.index.delete(n.id);
      stack.push(...n.children);
    }
  }

  /** Moves a variation one place up among its siblings. Returns false if it is already first. */
  promote(node: TreeNode): boolean {
    const parent = this.mutable(node).parent as MutableNode | undefined;
    if (!parent) return false;
    const at = parent.children.indexOf(this.mutable(node));
    if (at <= 0) return false;
    const [moved] = parent.children.splice(at, 1);
    if (moved) parent.children.splice(at - 1, 0, moved);
    return true;
  }

  /** Makes the line through `node` the main line by promoting it and its ancestors to first child. */
  promoteToMainline(node: TreeNode): void {
    let current = this.mutable(node);
    for (let parent = current.parent as MutableNode | undefined; parent;) {
      const at = parent.children.indexOf(current);
      if (at > 0) {
        parent.children.splice(at, 1);
        parent.children.unshift(current);
      }
      current = parent;
      parent = current.parent as MutableNode | undefined;
    }
  }

  /** Nodes from the first move down to `node` (the root is not included). */
  line(node: TreeNode): TreeNode[] {
    const out: TreeNode[] = [];
    for (let n = node; n.parent; n = n.parent) out.push(n);
    return out.reverse();
  }

  /** Follows first children from `from` to the end of the main line (excluding `from`). */
  mainline(from: TreeNode = this.root): TreeNode[] {
    const out: TreeNode[] = [];
    for (let n = from.children[0]; n; n = n.children[0]) out.push(n);
    return out;
  }

  /** Visits every move depth-first, main line before variations. */
  *walk(from: TreeNode = this.root): Generator<TreeNode> {
    const stack: TreeNode[] = [...from.children].reverse();
    for (let n = stack.pop(); n; n = stack.pop()) {
      yield n;
      for (let i = n.children.length - 1; i >= 0; i--) {
        const child = n.children[i];
        if (child) stack.push(child);
      }
    }
  }

  isMainline(node: TreeNode): boolean {
    for (let n = node; n.parent; n = n.parent) {
      if (n.parent.children[0] !== n) return false;
    }
    return true;
  }

  private mutable(node: TreeNode): MutableNode {
    const found = this.index.get(node.id);
    if (!found) throw new Error('Node does not belong to this tree');
    return found;
  }
}
