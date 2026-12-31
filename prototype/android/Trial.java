package game.lonefalcon.trial;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.io.IOException;
import java.util.Collections;

public final class Trial extends Activity {
    private WebView game;
    private static final String HOST = "appassets.androidplatform.net";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        game = new WebView(this);
        setContentView(game);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                android.net.Uri url = r.getUrl();
                String path = url.getPath();
                if ("https".equals(url.getScheme()) && HOST.equals(url.getHost()) &&
                    path != null && path.startsWith("/") && !path.contains("..")) {
                    String mime = path.endsWith(".wasm") ? "application/wasm" :
                        path.endsWith(".wav") ? "audio/wav" :
                        path.endsWith(".jpg") ? "image/jpeg" :
                        path.endsWith(".glb") ? "model/gltf-binary" :
                        path.endsWith(".js") ? "text/javascript" :
                        path.endsWith(".json") ? "application/json" :
                        path.endsWith(".css") ? "text/css" :
                        path.endsWith(".html") ? "text/html" : "application/octet-stream";
                    try {
                        return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                            200, "OK", Collections.singletonMap("Cache-Control", "no-store"),
                            getAssets().open(path.substring(1)));
                    } catch (IOException missing) { /* Local requests never fall back to the network. */ }
                }
                return new WebResourceResponse("text/plain", "UTF-8",404,"Missing",null,null);
            }
        });
        game.loadUrl("https://" + HOST + "/index.html");
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) game.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        else game.evaluateJavascript("window.suspendGame?.()", null);
    }
    @Override public void onBackPressed() { game.evaluateJavascript("window.suspendGame?.()", null); }
    @Override protected void onPause() {
        game.evaluateJavascript("window.suspendGame?.()",null);
        game.onPause();
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); game.onResume(); }
    @Override protected void onDestroy() { game.destroy(); super.onDestroy(); }
}
