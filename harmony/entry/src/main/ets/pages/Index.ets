import { webview } from '@kit.ArkWeb';
import { common } from '@kit.AbilityKit';
import { OfflineGame, START_PAGE } from '../host/OfflineGame';
import { FalconAudio } from '../audio/FalconAudio';

@Entry
@Component
struct Index {
  private readonly controller: webview.WebviewController = new webview.WebviewController();
  private readonly game: OfflineGame = new OfflineGame();
  private readonly audio: FalconAudio = new FalconAudio();
  private context?: common.UIAbilityContext;
  private attached: boolean = false;
  @State private problem: string = '';

  private readonly suspend = (): void => {
    this.audio.stop();
    if (this.attached) {
      this.controller.runJavaScript('window.suspendGame?.()').catch(() => {
        console.warn('Falcon: page not yet ready to pause');
      });
    }
  };

  aboutToAppear(): void {
    this.context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    try {
      this.context.eventHub.on('falcon.pause', this.suspend);
    } catch {
      console.warn('Falcon: using page visibility events only');
    }
    if (!this.game.load(this.context.resourceManager)) {
      this.problem = '离线游戏资源不完整，请重新安装。';
      return;
    }
    this.audio.prepare(this.context.resourceManager).catch(() => {
      console.warn('Falcon: native audio unavailable, keeping Web Audio');
    });
  }

  onBackPress(): boolean {
    if (this.problem.length > 0) {
      return false;
    }
    this.suspend();
    return true;
  }

  onPageHide(): void {
    this.suspend();
  }

  aboutToDisappear(): void {
    this.audio.release();
    try {
      this.context?.eventHub.off('falcon.pause', this.suspend);
      if (this.attached) {
        this.attached = false;
        this.controller.deleteJavaScriptRegister('FalconAudio');
      }
    } catch {
      console.warn('Falcon: page already detached');
    }
  }

  build() {
    Stack() {
      if (this.problem.length === 0) {
        Web({ src: START_PAGE, controller: this.controller })
          .width('100%')
          .height('100%')
          .backgroundColor($r('app.color.launch_background'))
          .javaScriptAccess(true)
          .domStorageAccess(true)
          .fileAccess(false)
          .geolocationAccess(false)
          .blockNetwork(true)
          .multiWindowAccess(false)
          .zoomAccess(false)
          .javaScriptProxy({
            object: this.audio,
            name: 'FalconAudio',
            methodList: ['ready', 'play', 'stop'],
            controller: this.controller
          })
          .onControllerAttached(() => { this.attached = true; })
          .onLoadIntercept(event => event.data.getRequestUrl() !== START_PAGE)
          .onInterceptRequest(event => this.game.respond(event.request))
          .onErrorReceive(event => {
            if (event.request.isMainFrame()) {
              this.problem = '无法打开本地游戏，请检查 ArkWeb 系统组件。';
            }
          })
          .onRenderExited(() => {
            this.audio.stop();
            this.problem = '游戏画面已停止，请重新打开应用。';
          })
      } else {
        Text(this.problem).fontColor('#F3E9D4').fontSize(18)
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor($r('app.color.launch_background'))
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
  }
}
