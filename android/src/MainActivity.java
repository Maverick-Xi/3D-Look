package io.github.maverickxi.look.preview;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.LinkedHashSet;

/** A local WebView shell. Only the document picker can grant access to files. */
public final class MainActivity extends Activity {
    private static final String PAGE = "https://appassets.androidplatform.net/index.html";
    private static final int OPEN = 1, SAVE = 2;
    private final Bridge bridge = new Bridge();
    private volatile boolean useEnglish = !"zh".equals(java.util.Locale.getDefault().getLanguage());
    private WebView view;
    private ValueCallback<Uri[]> chooser;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        FrameLayout page = new FrameLayout(this);
        page.addView(view, new FrameLayout.LayoutParams(-1, -1));
        setContentView(page);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            page.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
            getWindow().getInsetsController().setSystemBarsAppearance(
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            page.requestApplyInsets();
        }
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (r.isForMainFrame() && PAGE.equals(r.getUrl().toString()) && "GET".equals(r.getMethod())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("3D-Look.html"));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Local only", null,
                    new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (PAGE.equals(url)) {
                    v.evaluateJavascript("!!document.querySelector('#tree .node') || !!document.querySelector('dialog[open]')",
                        result -> {
                            if (!"true".equals(result)) toast(useEnglish ? "This app requires an up-to-date Android WebView with WebGL 2 and WebAssembly." : "无法启动，需使用支持 WebGL 2 和 WebAssembly 的新版系统 WebView。");
                        });
                }
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) { callback.onReceiveValue(null); return true; }
                chooser = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(pick, OPEN); }
                catch (RuntimeException e) { cancelChooser(); toast(useEnglish ? "No file picker is available." : "未找到可用的文件选择器。"); }
                return true;
            }
        });
        view.addJavascriptInterface(bridge, "LookAndroid");
        view.loadUrl(PAGE);
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }
    private static boolean document(Uri uri) {
        return uri != null && "content".equals(uri.getScheme());
    }
    private void cancelChooser() {
        if (chooser != null) { chooser.onReceiveValue(null); chooser = null; }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        boolean ok = result == RESULT_OK && data != null;
        if (request == OPEN && chooser != null) {
            LinkedHashSet<Uri> files = new LinkedHashSet<>();
            if (ok && document(data.getData())) files.add(data.getData());
            ClipData clip = ok ? data.getClipData() : null;
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri uri = clip.getItemAt(i).getUri();
                    if (document(uri)) files.add(uri);
                }
            }
            chooser.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
            chooser = null;
        } else if (request == SAVE) {
            bridge.destination(ok ? data.getData() : null);
        }
    }

    /** Synchronous chunk writes on WebView's bridge thread. No path or URI is accepted from script. */
    private final class Bridge {
        @JavascriptInterface public void openRepository() {
            runOnUiThread(() -> {
                if (view == null || isFinishing() || !PAGE.equals(view.getUrl())) return;
                Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/Maverick-Xi/3D-Look"))
                        .addCategory(Intent.CATEGORY_BROWSABLE);
                try { startActivity(open); }
                catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
                    toast(useEnglish ? "No browser available. Visit github.com/Maverick-Xi/3D-Look" : "未找到可用浏览器。请访问 github.com/Maverick-Xi/3D-Look");
                }
            });
        }

        @JavascriptInterface public void language(boolean english) { useEnglish = english; }
        private OutputStream stream;
        private Uri target;
        private int left;
        @JavascriptInterface public synchronized boolean begin(String name, int size) {
            if (left != 0 || target != null || name == null || size < 1 || size > 384 * 1024 * 1024) return false;
            boolean png = name.endsWith(".png");
            if (!png && !name.endsWith(".glb")) return false;
            String base = name.substring(0, name.length() - 4).replaceAll("[\\p{Cc}/\\\\:*?\"<>|]", "_");
            String title = base.substring(0, Math.min(base.length(), 96)) + (png ? ".png" : ".glb");
            Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(png ? "image/png" : "model/gltf-binary").putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                .putExtra(Intent.EXTRA_TITLE, title);
            left = size;
            runOnUiThread(() -> {
                try { startActivityForResult(save, SAVE); }
                catch (RuntimeException e) { destination(null); toast(useEnglish ? "No save location is available." : "未找到可用的保存位置。"); }
            });
            return true;
        }
        synchronized void destination(Uri uri) {
            if (left == 0 || view == null) return;
            target = document(uri) ? uri : null;
            if (target == null) left = 0;
            view.evaluateJavascript(target == null ? "window.lookSave(false)" : "window.lookSave(true)", null);
        }
        @JavascriptInterface public synchronized boolean write(String data) {
            if (target == null || data == null || data.length() > 262144 || left < 1) return false;
            try {
                byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
                if (bytes.length > left || bytes.length == 0) return false;
                if (stream == null) stream = getContentResolver().openOutputStream(target, "w");
                if (stream == null) return false;
                stream.write(bytes);
                left -= bytes.length;
                return true;
            } catch (IOException | RuntimeException e) { return false; }
        }
        @JavascriptInterface public synchronized boolean finish() {
            boolean success = left == 0 && stream != null;
            try { if (stream != null) stream.close(); }
            catch (IOException | RuntimeException e) { success = false; }
            target = null; left = 0; stream = null;
            return success;
        }
        @JavascriptInterface public void fullscreen(boolean enabled) {
            runOnUiThread(() -> {
                if (view == null) return;
                if (Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController bar = getWindow().getInsetsController();
                    bar.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    if (enabled) bar.hide(WindowInsets.Type.systemBars());
                    else bar.show(WindowInsets.Type.systemBars());
                } else {
                    view.setSystemUiVisibility(enabled ? View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : View.SYSTEM_UI_FLAG_VISIBLE);
                }
            });
        }
    }

    @Override public void onBackPressed() {
        view.evaluateJavascript("typeof window.lookBack==='function' && window.lookBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override protected void onDestroy() {
        cancelChooser();
        bridge.finish();
        view.removeJavascriptInterface("LookAndroid");
        view.destroy();
        view = null;
        super.onDestroy();
    }
}
