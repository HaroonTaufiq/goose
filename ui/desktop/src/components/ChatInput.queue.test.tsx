import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntlTestWrapper } from '../i18n/test-utils';
import { ChatState } from '../types/chatState';
import ChatInput from './ChatInput';
import { TooltipProvider } from './ui/Tooltip';

vi.mock('./ModelAndProviderContext', () => ({
  useModelAndProvider: () => ({ getCurrentModelAndProvider: async () => ({}) }),
}));
vi.mock('../hooks/useAudioRecorder', () => ({
  useAudioRecorder: () => ({ isRecording: false, isTranscribing: false }),
}));
vi.mock('./settings/models/bottom_bar/ModelsBottomBar', () => ({ default: () => null }));
vi.mock('./bottom_menu/DirSwitcher', () => ({ DirSwitcher: () => null }));
vi.mock('./GitBranchIndicator', () => ({ GitBranchIndicator: () => null }));
vi.mock('./bottom_menu/BottomMenuExtensionSelection', () => ({
  BottomMenuExtensionSelection: () => null,
}));

const handleSubmit = vi.fn();

function composer(sessionId: string, running: boolean) {
  return (
    <IntlTestWrapper>
      <TooltipProvider>
        <ChatInput
          sessionId={sessionId}
          chatState={ChatState.Idle}
          hasActiveRun={running}
          handleSubmit={handleSubmit}
          setView={vi.fn()}
          workingDir="/workspace"
          onWorkingDirChange={vi.fn()}
        />
      </TooltipProvider>
    </IntlTestWrapper>
  );
}

async function queueInRunningChat(sessionId: string, text: string) {
  const chat = render(composer(sessionId, true));
  await userEvent.type(screen.getByRole('textbox'), `${text}{Enter}`);
  expect(screen.getByText(text)).toBeInTheDocument();
  return chat;
}

describe('ChatInput message queue', () => {
  beforeEach(() => {
    handleSubmit.mockClear();
    vi.stubGlobal('appConfig', { get: () => undefined });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('keeps a queued message when its chat is unmounted, and sends it once the run ends', async () => {
    const chat = await queueInRunningChat('unmounted', 'run the tests');
    chat.unmount();

    const { rerender } = render(composer('unmounted', true));
    expect(screen.getByText('run the tests')).toBeInTheDocument();
    expect(handleSubmit).not.toHaveBeenCalled();

    rerender(composer('unmounted', false));
    await waitFor(() =>
      expect(handleSubmit).toHaveBeenCalledWith({ msg: 'run the tests', images: [] })
    );
    expect(handleSubmit).toHaveBeenCalledOnce();
    expect(screen.queryByText('run the tests')).not.toBeInTheDocument();
  });

  it('sends a queued message when the run ended while its chat was unmounted', async () => {
    const chat = await queueInRunningChat('finished', 'then commit');
    chat.unmount();

    render(composer('finished', false));
    await waitFor(() =>
      expect(handleSubmit).toHaveBeenCalledWith({ msg: 'then commit', images: [] })
    );
    expect(handleSubmit).toHaveBeenCalledOnce();
  });

  it('does not show a queued message in another chat', async () => {
    const chat = await queueInRunningChat('first', 'only for the first chat');
    chat.unmount();

    render(composer('second', true));
    expect(screen.queryByText('only for the first chat')).not.toBeInTheDocument();
  });
});
