package de.hufschlag.handstand;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

public class MainActivity extends Activity {

    private static final String HOME_URL = "https://tille182.github.io/wochenpost-7k4m/";
    private static final String ALLOWED_HOST = "tille182.github.io";
    private static final String ALLOWED_PATH_PREFIX = "/wochenpost-7k4m";
    private static final long AUTO_REFRESH_MS = 10L * 60L * 1000L;

    private WebView webView;
    private long lastLoadTimestamp = 0L;
    private boolean showingOfflinePage = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#FAF6FF"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#FAF6FF"));
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        configureSystemBars(root);
        configureWebView();

        loadHome();
    }

    private void configureSystemBars(final View root) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                );
            }
        } else {
            @SuppressWarnings("deprecation")
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }

        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                    v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                } else {
                    @SuppressWarnings("deprecation")
                    int top = insets.getSystemWindowInsetTop();
                    @SuppressWarnings("deprecation")
                    int bottom = insets.getSystemWindowInsetBottom();
                    @SuppressWarnings("deprecation")
                    int left = insets.getSystemWindowInsetLeft();
                    @SuppressWarnings("deprecation")
                    int right = insets.getSystemWindowInsetRight();
                    v.setPadding(left, top, right, bottom);
                }
                return insets;
            }
        });
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isAllowedUri(uri)) {
                    showingOfflinePage = false;
                    return false;
                }
                // Block all external URLs so the app stays strictly inside the newspaper
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && url.startsWith(HOME_URL)) {
                    lastLoadTimestamp = System.currentTimeMillis();
                    showingOfflinePage = false;
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showOfflinePage();
                }
            }
        });
    }

    private boolean isAllowedUri(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        String host = uri.getHost();
        String path = uri.getPath();
        if (!"https".equalsIgnoreCase(scheme)) return false;
        if (!ALLOWED_HOST.equalsIgnoreCase(host)) return false;
        return path != null && path.startsWith(ALLOWED_PATH_PREFIX);
    }

    private void loadHome() {
        showingOfflinePage = false;
        lastLoadTimestamp = System.currentTimeMillis();
        webView.loadUrl(HOME_URL);
    }

    private void showOfflinePage() {
        showingOfflinePage = true;
        String html = "<!DOCTYPE html><html lang='de'><head><meta charset='UTF-8'>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
                + "background:#FAF6FF;font-family:sans-serif;color:#332944;padding:24px;text-align:center;}"
                + ".card{background:#fff;border:2px solid #DECFFF;border-radius:24px;padding:28px 22px;max-width:340px;"
                + "box-shadow:0 8px 24px rgba(123,86,201,.12);}"
                + "h1{margin:0 0 10px;font-size:1.35rem;color:#462B7A;}"
                + "p{margin:0 0 18px;font-size:.98rem;line-height:1.5;color:#65597A;}"
                + "a{display:inline-block;background:#B89CF5;color:#fff;text-decoration:none;font-weight:700;"
                + "padding:12px 22px;border-radius:999px;}</style></head><body>"
                + "<div class='card'><h1>Gerade kein WLAN 🐴</h1>"
                + "<p>Verbinde dich kurz mit dem Internet und tippe dann auf den Knopf, um die neueste Ausgabe von <b>Hufschlag &amp; Handstand</b> zu laden.</p>"
                + "<a href='" + HOME_URL + "'>Nochmal laden</a></div></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            long elapsed = System.currentTimeMillis() - lastLoadTimestamp;
            if (showingOfflinePage || elapsed > AUTO_REFRESH_MS) {
                loadHome();
            }
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack() && !showingOfflinePage) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
