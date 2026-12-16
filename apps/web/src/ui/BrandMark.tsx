import logoMark from '../assets/logo-mark.svg?inline';

interface BrandMarkProps {
  size?: number;
}

/** The CheZZ mark: two knights, a large one at the bottom left and a small one at the top right. */
export function BrandMark({ size = 64 }: BrandMarkProps) {
  return <img class="brand-mark" src={logoMark} width={size} height={size} alt="" />;
}
