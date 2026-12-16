import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Dialog } from '../../ui/Dialog';
import { Swap } from '../../ui/Morph';
import { TabPanel, Tabs, type TabItem } from '../../ui/Tabs';
import { BoardSettings } from './BoardSettings';
import { ColorsEditor } from './ColorsEditor';
import { EngineSettings } from './EngineSettings';
import { SoundSettings } from './SoundSettings';

/** The tabs of Settings, in the order they are shown. */
export type SettingsTab = 'board' | 'colors' | 'sound' | 'engine';

/** A part of Settings that can be opened directly. */
export type SettingsSection = 'engine';

const PREFIX = 'settings';

const tabs = (): readonly TabItem<SettingsTab>[] => [
  {
    id: 'board',
    label: t('settings.tab.board'),
    tip: t('settings.tab.board.tip'),
    icon: 'board',
  },
  {
    id: 'colors',
    label: t('settings.tab.colors'),
    tip: t('settings.tab.colors.tip'),
    icon: 'palette',
  },
  { id: 'sound', label: t('settings.tab.sound'), tip: t('settings.tab.sound.tip'), icon: 'sound' },
  {
    id: 'engine',
    label: t('settings.tab.engine'),
    tip: t('settings.tab.engine.tip'),
    icon: 'bolt',
  },
];

/**
 * Settings, as four tabs: Board, Colours, Sound and Engine (the engine level, the Full engine download, live
 * analysis and game review). Each tab holds cards for its groups of related controls, so no tab needs the long
 * scroll that the single list had. `section` opens a tab directly.
 */
export function SettingsDialog({
  onClose,
  section,
}: {
  onClose: () => void;
  section?: SettingsSection | undefined;
}) {
  const [tab, setTab] = useState<SettingsTab>(section === 'engine' ? 'engine' : 'board');
  return (
    <Dialog title={t('settings.title')} onClose={onClose} wide>
      <Tabs
        tabs={tabs()}
        value={tab}
        onChange={setTab}
        label={t('settings.tabs')}
        prefix={PREFIX}
      />
      <TabPanel prefix={PREFIX} active={tab}>
        <Swap id={tab}>
          {tab === 'board' ? <BoardSettings /> : null}
          {tab === 'colors' ? <ColorsEditor /> : null}
          {tab === 'sound' ? <SoundSettings /> : null}
          {tab === 'engine' ? <EngineSettings /> : null}
        </Swap>
      </TabPanel>
      <p class="build-note">
        {t('settings.build', { label: __CHEZZ_BUILD__.label, date: __CHEZZ_BUILD__.date })}
      </p>
    </Dialog>
  );
}
