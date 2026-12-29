package com.kuldeeprajora.mitti;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.net.URLConnection;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28)
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String path = request.getUrl().getPath();
                if (request.getUrl().toString().startsWith(ORIGIN) && path != null && !path.contains("..")) {
                    String mime = path.endsWith(".js") ? "text/javascript" :
                        path.endsWith(".wasm") ? "application/wasm" : URLConnection.guessContentTypeFromName(path);
                    try {
                        return new WebResourceResponse(mime == null ? "application/octet-stream" : mime,
                            null, getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        web.loadUrl(ORIGIN+"index.html");
    }
    // Back pauses the game, then returns to the mission list. Only there does it leave the app.
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.__back && window.__back())", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override protected void onDestroy(){ web.destroy(); super.onDestroy(); }
    @Override protected void onPause(){ web.onPause(); super.onPause(); }
    @Override protected void onResume(){ super.onResume(); web.onResume(); }
}
