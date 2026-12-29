package com.kuldeeprajora.mitti;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import java.io.*;
import java.net.URLConnection;

public class MainActivity extends Activity {
    private WebView web;
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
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
    @Override protected void onPause(){ web.onPause(); super.onPause(); }
    @Override protected void onResume(){ super.onResume(); web.onResume(); }
}
