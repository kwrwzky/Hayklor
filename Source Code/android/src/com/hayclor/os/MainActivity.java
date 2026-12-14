package com.hayclor.os;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Hayklor — hosts the app (assets/www) in the system WebView. Owner and sole developer: Kwrwzky.
 *
 * The pages are served from https://appassets.androidplatform.net/ — a host reserved by Android for exactly
 * this purpose — through shouldInterceptRequest. That gives the app a real secure origin: localStorage persists
 * under a stable origin, the clipboard API works, and nothing is ever fetched from the network.
 */
public class MainActivity extends Activity {

    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST + "/";
    static final int REQ_SAVE = 41, REQ_OPEN = 42, REQ_CHOOSER = 43, REQ_NOTIF = 44;
    static final int MAX_IMPORT_BYTES = 6 * 1024 * 1024;

    WebView web;
    ValueCallback<Uri[]> chooserCallback;
    String pendingSaveText;
    int barColor = 0xFF08080F;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        int bg = 0xFF08080F;
        try {
            getWindow().setStatusBarColor(bg);
            getWindow().setNavigationBarColor(bg);
        } catch (Throwable ignored) { }

        web = new WebView(this);
        web.setBackgroundColor(bg);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(true);
        // an app, not a web page: no scrollbars drawn by the WebView (the grey line above the navigation keys)
        web.setHorizontalScrollBarEnabled(false);
        web.setVerticalScrollBarEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);                 // the app has its own font-size setting
        s.setSupportZoom(false);            // no pinch / double-tap zoom
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(false);        // layout width = the WebView's own width, always
        s.setLoadWithOverviewMode(false);   // never zoom out to fit an over-wide page
        s.setSupportMultipleWindows(false); // target=_blank links come back through shouldOverrideUrlLoading
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " HayklorApp/" + BuildInfo.VERSION);
        WebView.setWebContentsDebuggingEnabled(BuildInfo.DEBUGGABLE);

        web.setWebViewClient(new AppClient());
        web.setWebChromeClient(new AppChrome());
        web.addJavascriptInterface(new Bridge(), "HayclorNative");
        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
    }

    /* ------------------------------------------------------------------ serving assets/www */

    WebResourceResponse asset(String path) {
        try {
            if (path == null || path.length() == 0 || "/".equals(path)) path = "/index.html";
            if (path.contains("..")) return notFound();
            String file = "www" + path;
            InputStream in = getAssets().open(file);
            String mime = mimeOf(file);
            boolean text = mime.startsWith("text/") || mime.endsWith("javascript") || mime.endsWith("json") || mime.endsWith("svg+xml");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "utf-8" : null, in);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-cache");
            h.put("Access-Control-Allow-Origin", ORIGIN.substring(0, ORIGIN.length() - 1));
            r.setResponseHeaders(h);
            return r;
        } catch (IOException e) {
            return notFound();
        }
    }

    static WebResourceResponse notFound() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        r.setStatusCodeAndReasonPhrase(404, "Not Found");
        return r;
    }

    static String mimeOf(String f) {
        String n = f.toLowerCase();
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".js")) return "application/javascript";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".woff")) return "font/woff";
        if (n.endsWith(".ttf")) return "font/ttf";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    class AppClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (u != null && HOST.equals(u.getHost())) return asset(u.getPath());
            return null;
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            if (url != null && url.startsWith(ORIGIN)) return false;
            openExternal(url);
            return true; // anything outside the app (links in notes) opens in the user's browser
        }
    }

    class AppChrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (chooserCallback != null) chooserCallback.onReceiveValue(null);
            chooserCallback = callback;
            try {
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                startActivityForResult(Intent.createChooser(i, null), REQ_CHOOSER);
                return true;
            } catch (ActivityNotFoundException e) {
                chooserCallback = null;
                callback.onReceiveValue(null);
                return false;
            }
        }
    }

    void openExternal(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i);
        } catch (Throwable ignored) { }
    }

    void js(final String code) {
        runOnUiThread(new Runnable() {
            public void run() {
                if (web != null) web.evaluateJavascript(code, null);
            }
        });
    }

    /* ------------------------------------------------------------------ bridge exposed to JS as window.HayclorNative */

    class Bridge {
        @JavascriptInterface
        public String version() { return BuildInfo.VERSION; }

        @JavascriptInterface
        public void haptic(final String kind) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (web == null) return;
                    int c;
                    if ("confirm".equals(kind)) c = Build.VERSION.SDK_INT >= 30 ? 16 /* CONFIRM */ : HapticFeedbackConstants.VIRTUAL_KEY;
                    else if ("heavy".equals(kind)) c = HapticFeedbackConstants.LONG_PRESS;
                    else c = 4; /* CLOCK_TICK */
                    try { web.performHapticFeedback(c, HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING); } catch (Throwable ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void setBars(final String hex) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        // Only the system bars, and only when the colour really changes. Re-setting the WebView's own
                        // background repainted the whole page and showed as a flash after every tap.
                        int c = Color.parseColor(hex);
                        if (c == barColor) return;
                        barColor = c;
                        getWindow().setStatusBarColor(c);
                        getWindow().setNavigationBarColor(c);
                    } catch (Throwable ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void saveFile(final String name, final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    pendingSaveText = text;
                    try {
                        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("application/json");
                        i.putExtra(Intent.EXTRA_TITLE, name);
                        startActivityForResult(i, REQ_SAVE);
                    } catch (Throwable e) {
                        pendingSaveText = null;
                        js("window.__nativeSaved && window.__nativeSaved(false)");
                    }
                }
            });
        }

        @JavascriptInterface
        public void openFile() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                        startActivityForResult(i, REQ_OPEN);
                    } catch (Throwable ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void share(final String text, final String title) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_SUBJECT, title);
                        i.putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(i, null));
                    } catch (Throwable ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void schedule(int id, String atMillis, String title, String body) {
            try { ReminderReceiver.schedule(getApplicationContext(), id, Long.parseLong(atMillis), title, body); } catch (Throwable ignored) { }
        }

        @JavascriptInterface
        public void cancel(int id) {
            try { ReminderReceiver.cancel(getApplicationContext(), id); } catch (Throwable ignored) { }
        }

        @JavascriptInterface
        public String notifPermission() {
            if (Build.VERSION.SDK_INT < 33) return "granted";
            return checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED ? "granted" : "prompt";
        }

        @JavascriptInterface
        public void requestNotifPermission() {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (Build.VERSION.SDK_INT >= 33) {
                        try { requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF); }
                        catch (Throwable e) { js("window.__nativeNotifPermission && window.__nativeNotifPermission(false)"); }
                    } else {
                        js("window.__nativeNotifPermission && window.__nativeNotifPermission(true)");
                    }
                }
            });
        }
    }

    /* ------------------------------------------------------------------ results */

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == REQ_NOTIF) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            js("window.__nativeNotifPermission && window.__nativeNotifPermission(" + granted + ")");
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_SAVE) {
            String text = pendingSaveText;
            pendingSaveText = null;
            if (resultCode != RESULT_OK) return; // user cancelled the save dialog: nothing to report
            boolean ok = false;
            if (data != null && data.getData() != null && text != null) ok = writeText(data.getData(), text);
            js("window.__nativeSaved && window.__nativeSaved(" + ok + ")");
            return;
        }
        if (requestCode == REQ_OPEN) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                String text = readText(data.getData());
                js("window.__nativeFileOpened && window.__nativeFileOpened(" + JSONObject.quote(text == null ? "" : text) + ")");
            }
            return;
        }
        if (requestCode == REQ_CHOOSER) {
            if (chooserCallback != null) {
                Uri[] result = null;
                if (resultCode == RESULT_OK && data != null && data.getData() != null) result = new Uri[]{data.getData()};
                chooserCallback.onReceiveValue(result);
                chooserCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    boolean writeText(Uri uri, String text) {
        OutputStream os = null;
        try {
            try { os = getContentResolver().openOutputStream(uri, "wt"); }
            catch (Throwable e) { os = getContentResolver().openOutputStream(uri); }
            if (os == null) return false;
            os.write(text.getBytes("UTF-8"));
            os.flush();
            return true;
        } catch (Throwable e) {
            return false;
        } finally {
            if (os != null) try { os.close(); } catch (Throwable ignored) { }
        }
    }

    String readText(Uri uri) {
        InputStream in = null;
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n, total = 0;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > MAX_IMPORT_BYTES) return null;
                bos.write(buf, 0, n);
            }
            return new String(bos.toByteArray(), "UTF-8");
        } catch (Throwable e) {
            return null;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) { }
        }
    }

    /* ------------------------------------------------------------------ lifecycle */

    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(window.__nativeBack && window.__nativeBack()) ? 'yes' : 'no'", new ValueCallback<String>() {
            public void onReceiveValue(String v) {
                if (!"\"yes\"".equals(v)) moveTaskToBack(true); // keep state in memory, like a home press
            }
        });
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.evaluateJavascript("window.__nativePause && window.__nativePause()", null);
            web.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.__nativeResume && window.__nativeResume()", null);
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            try { web.destroy(); } catch (Throwable ignored) { }
            web = null;
        }
        super.onDestroy();
    }
}
