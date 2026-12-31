import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';

export default class EntryAbility extends UIAbility {
  private stage?: window.WindowStage;

  private readonly onStageEvent = (event: window.WindowStageEventType): void => {
    if (event === window.WindowStageEventType.INACTIVE || event === window.WindowStageEventType.HIDDEN) {
      this.suspend();
    } else if (event === window.WindowStageEventType.ACTIVE) {
      this.immersive();
    }
  };

  private suspend(): void {
    try {
      this.context.eventHub.emit('falcon.pause');
    } catch {
      console.warn('Falcon: game page already closed');
    }
  }

  private async immersive(): Promise<void> {
    try {
      const main = this.stage?.getMainWindowSync();
      if (main) {
        await main.setWindowLayoutFullScreen(true);
        await main.setWindowSystemBarEnable([]);
      }
    } catch {
      console.warn('Falcon: immersive layout unavailable');
    }
  }

  onWindowStageCreate(stage: window.WindowStage): void {
    this.stage = stage;
    this.immersive();
    try {
      stage.on('windowStageEvent', this.onStageEvent);
    } catch {
      console.warn('Falcon: window focus events unavailable');
    }
    stage.loadContent('pages/Index').catch(() => {
      console.error('Falcon: could not load the game page');
    });
  }

  onBackground(): void {
    this.suspend();
  }

  onWindowStageDestroy(): void {
    try {
      this.stage?.off('windowStageEvent', this.onStageEvent);
    } catch {
      console.warn('Falcon: window stage already closed');
    }
    this.stage = undefined;
  }
}
