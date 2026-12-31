package com.deskcontrol.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Environment;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JsResult;
import android.webkit.HttpAuthHandler;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/www/index.html#/remote";
    private static final String RELEASE_API = "https://api.github.com/repos/2436136932/deskcontrol/releases/latest";
    private static final String RELEASES_PAGE = "https://github.com/2436136932/deskcontrol/releases/latest";
    private static final long STARTUP_UPDATE_DELAY_MS = 3500;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static volatile MainActivity activeInstance;
    private static final int REQUEST_MEDIA_PROJECTION = 41011;
    private static final int REQUEST_NOTIFICATION_PERMISSION = 41012;
    private WebView webView;
    private String appVersion = "1.3.0";
    private boolean pendingCaptureRequest = false;
    private static final String UPDATE_PREFS = "deskcontrol_update";
    private static final String UPDATE_ID_KEY = "download_id";
    private static final String IDENTITY_PREFS = "deskcontrol_device_identity";
    private static final String IDENTITY_KEY = "installation_id";
    private long updateDownloadId = -1;
    private Uri pendingInstallUri;
    private boolean waitingInstallPermission = false;
    private BroadcastReceiver updateDownloadReceiver;
    private AlertDialog updateProgressDialog;
    private ProgressBar updateProgressBar;
    private TextView updateProgressText;
    private String updateProgressVersion = "";
    private boolean remoteImmersiveEnabled = false;
    private final Runnable updateProgressPoller = new Runnable() {
        @Override
        public void run() {
            if (updateProgressDialog == null || !updateProgressDialog.isShowing()) return;
            if (refreshUpdateProgress()) mainHandler.postDelayed(this, 250);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = this;
        updateDownloadId = getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE)
                .getLong(UPDATE_ID_KEY, -1);
        updateDownloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id != -1 && id == updateDownloadId) completeUpdateDownload();
            }
        };
        IntentFilter updateFilter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(updateDownloadReceiver, updateFilter, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(updateDownloadReceiver, updateFilter);
        }
        try {
            appVersion = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception ignored) {
        }

        getWindow().setStatusBarColor(Color.rgb(17, 24, 39));
        getWindow().setNavigationBarColor(Color.rgb(17, 24, 39));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(17, 24, 39));
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(webView);
        if (Build.VERSION.SDK_INT >= 35) {
            // Android 15 强制 edge-to-edge：给网页内容让出状态栏、刘海和手势导航区域。
            webView.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Vite's ES module entry is loaded from file:///android_asset. Android WebView
        // blocks module scripts from file origins unless file-origin access is enabled,
        // which otherwise leaves the dark WebView background as an apparent black screen.
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setSafeBrowsingEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " DeskControlApp/" + appVersion);

        WebView.setWebContentsDebuggingEnabled(false);
        webView.addJavascriptInterface(new NativeBridge(), "DeskControlApp");
        webView.addJavascriptInterface(new NativeHostBridge(), "DeskControlAndroidHost");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                if (isFinishing()) return false;
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("确定", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                if (isFinishing()) return false;
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("确定", (d, w) -> result.confirm())
                        .setNegativeButton("取消", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });
        webView.setWebViewClient(new DeskControlWebViewClient());

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
        mainHandler.postDelayed(() -> checkForUpdates(false), STARTUP_UPDATE_DELAY_MS);
    }

    private final class DeskControlWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme();
            // 本地资产、content、about、javascript 一律留在 WebView 内处理；
            // 仅 http/https 交给系统浏览器/应用，避免 file:// 触发 FileUriExposedException。
            if ("file".equals(scheme) || "content".equals(scheme) || "about".equals(scheme) || "javascript".equals(scheme)) {
                return false;
            }
            if ("https".equals(scheme) || "http".equals(scheme)) {
                openExternal(uri);
                return true;
            }
            return true;
        }

        @Override
        public void onReceivedHttpAuthRequest(WebView view, HttpAuthHandler handler, String host, String realm) {
            showGatewayLogin(handler, host);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) {
                String desc = error != null ? String.valueOf(error.getDescription()) : "";
                int code = error != null ? error.getErrorCode() : 0;
                System.err.println("DeskControl WebView main-frame error code=" + code + " desc=" + desc + " url=" + request.getUrl());
                String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                        + "<style>body{font-family:sans-serif;background:#111827;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center}"
                        + "button{margin-top:24px;padding:12px 28px;border:0;border-radius:8px;background:#FFD54A;color:#111827;font-size:16px;font-weight:700}</style></head>"
                        + "<body><div><h2>暂时无法连接 DeskControl</h2><p>请检查手机网络后重试</p>"
                        + "<button onclick='DeskControlApp.reloadApp()'>重新连接</button></div></body></html>";
                view.loadDataWithBaseURL(START_URL, html, "text/html", "utf-8", START_URL);
            }
        }
    }

    private void showGatewayLogin(HttpAuthHandler handler, String host) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(22 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad / 2, pad, 0);

        EditText username = new EditText(this);
        username.setHint("入口用户名");
        username.setSingleLine(true);
        username.setInputType(InputType.TYPE_CLASS_TEXT);
        username.setGravity(Gravity.CENTER_VERTICAL);
        box.addView(username);

        EditText password = new EditText(this);
        password.setHint("入口密码");
        password.setSingleLine(true);
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        password.setGravity(Gravity.CENTER_VERTICAL);
        box.addView(password);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("DeskControl 入口认证")
                .setMessage("服务器：" + host + "\n请输入云端入口的用户名和密码")
                .setView(box)
                .setCancelable(false)
                .setPositiveButton("登录", (d, which) -> {
                    String user = username.getText().toString().trim();
                    String pass = password.getText().toString();
                    if (user.isEmpty() || pass.isEmpty()) {
                        handler.cancel();
                        Toast.makeText(this, "用户名和密码均不能为空", Toast.LENGTH_SHORT).show();
                    } else {
                        handler.proceed(user, pass);
                    }
                })
                .setNegativeButton("取消", (d, which) -> handler.cancel())
                .create();
        dialog.show();
    }

    private final class NativeBridge {
        @JavascriptInterface
        public void checkForUpdates() {
            mainHandler.post(() -> MainActivity.this.checkForUpdates(true));
        }

        @JavascriptInterface
        public void setRemoteImmersiveEnabled(boolean enabled) {
            mainHandler.post(() -> MainActivity.this.applyRemoteImmersiveMode(enabled));
        }

        @JavascriptInterface
        public void openExternal(String url) {
            try {
                Uri uri = Uri.parse(url);
                String scheme = uri.getScheme();
                if (!"https".equals(scheme) && !"http".equals(scheme)) return;
                mainHandler.post(() -> MainActivity.this.openExternal(uri));
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void reloadApp() {
            mainHandler.post(() -> {
                if (webView != null) webView.loadUrl(START_URL);
            });
        }

        @JavascriptInterface
        public String getInstallationId() {
            return MainActivity.this.getOrCreateInstallationId(false);
        }

        @JavascriptInterface
        public String resetInstallationId() {
            return MainActivity.this.getOrCreateInstallationId(true);
        }
    }

    private synchronized String getOrCreateInstallationId(boolean reset) {
        android.content.SharedPreferences prefs = getSharedPreferences(IDENTITY_PREFS, MODE_PRIVATE);
        String value = reset ? "" : prefs.getString(IDENTITY_KEY, "");
        if (value == null || !value.matches("[a-f0-9]{64}")) {
            byte[] bytes = new byte[32];
            new SecureRandom().nextBytes(bytes);
            StringBuilder builder = new StringBuilder(64);
            for (byte item : bytes) builder.append(String.format(Locale.US, "%02x", item & 0xff));
            value = builder.toString();
            prefs.edit().putString(IDENTITY_KEY, value).commit();
        }
        return value;
    }

    private final class NativeHostBridge {
        @JavascriptInterface
        public String getStatus() {
            try {
                JSONObject result = new JSONObject();
                result.put("sdk", Build.VERSION.SDK_INT);
                result.put("screenActive", ScreenCaptureService.isRunning);
                result.put("accessibilityEnabled", DeskControlAccessibilityService.isReady());
                result.put("width", ScreenCaptureService.frameWidth);
                result.put("height", ScreenCaptureService.frameHeight);
                result.put("frames", ScreenCaptureService.framesSent);
                return result.toString();
            } catch (Exception ignored) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void requestScreenCapture() {
            mainHandler.post(() -> MainActivity.this.beginScreenCaptureFlow());
        }

        @JavascriptInterface
        public void stopScreenCapture() {
            mainHandler.post(() -> {
                stopService(new Intent(MainActivity.this, ScreenCaptureService.class));
                ScreenCaptureService.isRunning = false;
            });
        }

        @JavascriptInterface
        public void openAccessibilitySettings() {
            mainHandler.post(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                    Toast.makeText(MainActivity.this,
                            "请在无障碍列表中找到 DeskControl 并手动开启",
                            Toast.LENGTH_LONG).show();
                } catch (Exception error) {
                    Toast.makeText(MainActivity.this, "请手动进入系统设置 → 无障碍 → DeskControl", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void dispatchInput(String rawJson) {
            mainHandler.post(() -> DeskControlAccessibilityService.dispatchJson(rawJson));
        }
    }

    private void beginScreenCaptureFlow() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            Toast.makeText(this, "Android 被控端需要 Android 10 或更高版本", Toast.LENGTH_LONG).show();
            return;
        }
        if (!DeskControlAccessibilityService.isReady()) {
            Toast.makeText(this, "请先在系统无障碍设置中开启 DeskControl 服务", Toast.LENGTH_LONG).show();
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            pendingCaptureRequest = true;
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATION_PERMISSION);
            return;
        }
        launchMediaProjectionPrompt();
    }

    private void launchMediaProjectionPrompt() {
        try {
            MediaProjectionManager manager =
                    (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            startActivityForResult(manager.createScreenCaptureIntent(), REQUEST_MEDIA_PROJECTION);
        } catch (Exception error) {
            Toast.makeText(this, "无法打开屏幕共享授权窗口", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_NOTIFICATION_PERMISSION && pendingCaptureRequest) {
            pendingCaptureRequest = false;
            // The foreground service notification controls remain visible in the system task manager.
            launchMediaProjectionPrompt();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_MEDIA_PROJECTION) return;
        if (resultCode != RESULT_OK || data == null) {
            Toast.makeText(this, "已取消屏幕共享授权", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            Intent service = new Intent(this, ScreenCaptureService.class);
            service.setAction(ScreenCaptureService.ACTION_START);
            service.putExtra(ScreenCaptureService.EXTRA_RESULT_CODE, resultCode);
            service.putExtra(ScreenCaptureService.EXTRA_RESULT_DATA, data);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(service);
            } else {
                startService(service);
            }
            Toast.makeText(this, "屏幕共享已开始，请保持解锁状态", Toast.LENGTH_LONG).show();
        } catch (Exception error) {
            Toast.makeText(this, "启动屏幕共享服务失败", Toast.LENGTH_LONG).show();
        }
    }

    public static void deliverFrame(String base64, int width, int height) {
        MainActivity activity = activeInstance;
        if (activity == null) return;
        activity.mainHandler.post(() -> {
            if (activity.webView == null) return;
            String js = "window.__dcAndroidFrame&&window.__dcAndroidFrame('"
                    + base64 + "'," + width + "," + height + ")";
            try {
                activity.webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
            }
        });
    }

    private void checkForUpdates(boolean userInitiated) {
        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(RELEASE_API).openConnection();
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(8000);
                connection.setRequestProperty("Accept", "application/vnd.github+json");
                connection.setRequestProperty("User-Agent", "DeskControl-Android/" + appVersion);
                int status = connection.getResponseCode();
                if (status != 200) {
                    throw new IllegalStateException("GitHub release API returned HTTP " + status);
                }
                StringBuilder body = new StringBuilder();
                try (InputStream in = connection.getInputStream();
                     BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        body.append(line);
                    }
                }
                JSONObject release = new JSONObject(body.toString());
                String tag = release.optString("tag_name", "").trim();
                String latest = normalizeVersion(tag);
                if (latest.isEmpty()) {
                    throw new IllegalStateException("Release version is missing");
                }
                if (compareVersions(latest, normalizeVersion(appVersion)) <= 0) {
                    if (userInitiated) {
                        mainHandler.post(() -> new AlertDialog.Builder(this)
                                .setTitle("检查更新")
                                .setMessage("当前已是最新版本 v" + appVersion)
                                .setPositiveButton("确定", null)
                                .show());
                    }
                    return;
                }

                String downloadUrl = release.optString("html_url", RELEASES_PAGE);
                JSONArray assets = release.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject asset = assets.optJSONObject(i);
                        if (asset == null) continue;
                        String name = asset.optString("name", "").toLowerCase();
                        if (name.endsWith(".apk")) {
                            downloadUrl = asset.optString("browser_download_url", downloadUrl);
                            break;
                        }
                    }
                }
                String notes = release.optString("body", "").trim();
                if (notes.length() > 900) {
                    notes = notes.substring(0, 900) + "…";
                }
                String message = "发现新版本 v" + latest + "\n当前版本 v" + appVersion
                        + (notes.isEmpty() ? "" : "\n\n" + notes)
                        + "\n\n是否在应用内下载并安装更新？";
                final String target = downloadUrl;
                mainHandler.post(() -> new AlertDialog.Builder(this)
                        .setTitle("DeskControl 有可用更新")
                        .setMessage(message)
                        .setPositiveButton("立即下载更新", (d, w) -> startInAppUpdate(target, latest))
                        .setNegativeButton("稍后", null)
                        .show());
            } catch (Exception error) {
                if (userInitiated) {
                    mainHandler.post(() -> Toast.makeText(
                            this, "检查更新失败，请确认手机可以访问 GitHub 后重试", Toast.LENGTH_LONG).show());
                }
            } finally {
                if (connection != null) connection.disconnect();
            }
        }, "DeskControlUpdateCheck").start();
    }

    private void startInAppUpdate(String url, String version) {
        try {
            if (updateDownloadId != -1) {
                Toast.makeText(this, "更新正在下载，请稍候", Toast.LENGTH_SHORT).show();
                showUpdateProgressDialog(version);
                return;
            }
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            File destinationDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (destinationDir != null) {
                File old = new File(destinationDir, "DeskControl-" + version + ".apk");
                if (old.exists()) old.delete();
            }
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("DeskControl 更新 v" + version);
            request.setDescription("应用内下载，完成后直接进入安装");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(true);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "DeskControl-" + version + ".apk");
            updateDownloadId = manager.enqueue(request);
            getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE).edit()
                    .putLong(UPDATE_ID_KEY, updateDownloadId).apply();
            showUpdateProgressDialog(version);
            Toast.makeText(this, "已开始应用内下载，完成后自动打开安装器", Toast.LENGTH_LONG).show();
        } catch (Exception error) {
            updateDownloadId = -1;
            getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE).edit().remove(UPDATE_ID_KEY).apply();
            new AlertDialog.Builder(this)
                    .setTitle("下载更新失败")
                    .setMessage("应用内下载未能开始，请检查网络后重试。")
                    .setPositiveButton("确定", null)
                    .show();
        }
    }

    private int dpToPx(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    /**
     * 远程控制页面进入沉浸式全屏：隐藏顶部系统状态栏，从顶部滑动可短暂显示。
     * 返回应用内设备列表时恢复状态栏；不隐藏底部导航区域。
     */
    private void applyRemoteImmersiveMode(boolean enabled) {
        remoteImmersiveEnabled = enabled;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            if (enabled) {
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.statusBars());
            } else {
                controller.show(WindowInsets.Type.statusBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
            }
        } else {
            View decor = getWindow().getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (enabled) {
                flags |= View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            } else {
                flags &= ~(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    private void dismissUpdateProgressDialog() {
        mainHandler.removeCallbacks(updateProgressPoller);
        AlertDialog dialog = updateProgressDialog;
        updateProgressDialog = null;
        updateProgressBar = null;
        updateProgressText = null;
        if (dialog != null) {
            try {
                if (dialog.isShowing()) dialog.dismiss();
            } catch (Exception ignored) {
            }
        }
    }

    private void showUpdateProgressDialog(String version) {
        if (isFinishing()) return;
        if (version != null && !version.isEmpty()) updateProgressVersion = version;
        if (updateProgressDialog != null && updateProgressDialog.isShowing()) {
            refreshUpdateProgress();
            return;
        }
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        int horizontal = dpToPx(24);
        int top = dpToPx(8);
        int bottom = dpToPx(10);
        container.setPadding(horizontal, top, horizontal, bottom);

        TextView statusText = new TextView(this);
        statusText.setTextColor(Color.rgb(70, 80, 94));
        statusText.setTextSize(15);
        statusText.setLineSpacing(0, 1.22f);
        statusText.setText("正在连接更新服务器，准备下载…");
        container.addView(statusText, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));

        ProgressBar progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setIndeterminate(true);
        progressBar.setMax(100);
        LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dpToPx(10));
        barParams.topMargin = dpToPx(20);
        container.addView(progressBar, barParams);

        String title = updateProgressVersion == null || updateProgressVersion.isEmpty()
                ? "正在更新 DeskControl"
                : "正在下载 DeskControl v" + updateProgressVersion;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(title)
                .setView(container)
                .setCancelable(true)
                .setNegativeButton("后台下载", (d, w) -> dismissUpdateProgressDialog())
                .setOnCancelListener(d -> dismissUpdateProgressDialog())
                .create();
        updateProgressDialog = dialog;
        updateProgressBar = progressBar;
        updateProgressText = statusText;
        dialog.show();
        mainHandler.removeCallbacks(updateProgressPoller);
        mainHandler.post(updateProgressPoller);
    }

    /**
     * 读取系统 DownloadManager 的已下载字节和总字节并刷新进度条。
     * 返回 true 表示下载仍在进行；完成或失败时转入 completeUpdateDownload 做安装/错误处理。
     */
    private boolean refreshUpdateProgress() {
        long id = updateDownloadId;
        if (id == -1) {
            dismissUpdateProgressDialog();
            return false;
        }
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        Cursor cursor = null;
        try {
            cursor = manager.query(new DownloadManager.Query().setFilterById(id));
            if (cursor == null || !cursor.moveToFirst()) {
                clearUpdateDownload();
                return false;
            }
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status == DownloadManager.STATUS_SUCCESSFUL || status == DownloadManager.STATUS_FAILED) {
                dismissUpdateProgressDialog();
                completeUpdateDownload();
                return false;
            }
            long downloaded = Math.max(0, cursor.getLong(
                    cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
            long total = cursor.getLong(
                    cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            double downloadedMb = downloaded / (1024.0 * 1024.0);
            ProgressBar bar = updateProgressBar;
            TextView label = updateProgressText;
            if (bar != null && label != null) {
                if (total > 0) {
                    int percent = (int) Math.max(0, Math.min(100, downloaded * 100 / total));
                    bar.setIndeterminate(false);
                    bar.setProgress(percent);
                    label.setText(String.format(Locale.US,
                            "已下载 %.1f MB / %.1f MB\n当前进度 %d%%%s",
                            downloadedMb, total / (1024.0 * 1024.0), percent,
                            status == DownloadManager.STATUS_PAUSED ? "\n等待网络恢复…" : ""));
                } else {
                    bar.setIndeterminate(true);
                    label.setText(String.format(Locale.US,
                            "已下载 %.1f MB\n正在等待服务器返回文件总大小…", downloadedMb));
                }
            }
            return true;
        } catch (Exception error) {
            TextView label = updateProgressText;
            if (label != null) label.setText("暂时无法读取下载进度，系统通知栏仍会显示下载进度。");
            return true;
        } finally {
            if (cursor != null) cursor.close();
        }
    }

    private void clearUpdateDownload() {
        dismissUpdateProgressDialog();
        updateDownloadId = -1;
        getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE).edit().remove(UPDATE_ID_KEY).apply();
    }

    private void completeUpdateDownload() {
        if (updateDownloadId == -1) return;
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(updateDownloadId));
        try {
            if (cursor == null || !cursor.moveToFirst()) return;
            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status == DownloadManager.STATUS_SUCCESSFUL) {
                Uri uri = manager.getUriForDownloadedFile(updateDownloadId);
                clearUpdateDownload();
                if (uri != null) {
                    pendingInstallUri = uri;
                    installDownloadedUpdate();
                } else {
                    Toast.makeText(this, "下载完成但无法读取安装包，请重试", Toast.LENGTH_LONG).show();
                }
            } else if (status == DownloadManager.STATUS_FAILED) {
                int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                clearUpdateDownload();
                Toast.makeText(this, "更新下载失败（" + reason + "），请检查网络后重试", Toast.LENGTH_LONG).show();
            }
        } catch (Exception error) {
            Toast.makeText(this, "读取更新下载状态失败", Toast.LENGTH_SHORT).show();
        } finally {
            if (cursor != null) cursor.close();
        }
    }

    private void installDownloadedUpdate() {
        if (pendingInstallUri == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getPackageManager().canRequestPackageInstalls()) {
            waitingInstallPermission = true;
            Toast.makeText(this, "请在系统设置中允许 DeskControl 安装未知应用", Toast.LENGTH_LONG).show();
            try {
                Intent settings = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                startActivity(settings);
            } catch (Exception error) {
                Toast.makeText(this, "请手动进入设置 → 应用 → 特殊权限 → 安装未知应用", Toast.LENGTH_LONG).show();
            }
            return;
        }
        waitingInstallPermission = false;
        Uri uri = pendingInstallUri;
        pendingInstallUri = null;
        try {
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(uri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(install);
        } catch (Exception error) {
            Toast.makeText(this, "无法启动安装器，请重新下载更新", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (remoteImmersiveEnabled) applyRemoteImmersiveMode(true);
        if (waitingInstallPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && getPackageManager().canRequestPackageInstalls()) {
            waitingInstallPermission = false;
            installDownloadedUpdate();
            return;
        }
        if (updateDownloadId != -1) {
            // 回到应用时重新显示应用内下载进度；若已完成/失败则 refresh 会进入安装或错误处理。
            showUpdateProgressDialog("");
            refreshUpdateProgress();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // 从通知栏、系统弹窗或输入法返回后，重新恢复沉浸式状态栏。
        if (hasFocus && remoteImmersiveEnabled) applyRemoteImmersiveMode(true);
    }

    private static String normalizeVersion(String version) {
        if (version == null) return "";
        String normalized = version.trim();
        if (normalized.startsWith("v") || normalized.startsWith("V")) {
            normalized = normalized.substring(1);
        }
        int suffix = normalized.indexOf('-');
        if (suffix >= 0) normalized = normalized.substring(0, suffix);
        return normalized;
    }

    private static int compareVersions(String left, String right) {
        String[] a = left.split("\\.");
        String[] b = right.split("\\.");
        int count = Math.max(a.length, b.length);
        for (int i = 0; i < count; i++) {
            int av = 0;
            int bv = 0;
            try {
                av = i < a.length ? Integer.parseInt(a[i].replaceAll("[^0-9].*$", "")) : 0;
            } catch (Exception ignored) {
            }
            try {
                bv = i < b.length ? Integer.parseInt(b[i].replaceAll("[^0-9].*$", "")) : 0;
            } catch (Exception ignored) {
            }
            if (av != bv) return av > bv ? 1 : -1;
        }
        return 0;
    }

    private void openExternal(Uri uri) {
        String scheme = uri != null ? uri.getScheme() : null;
        if (!"https".equals(scheme) && !"http".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "未找到可打开该链接的应用", Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Toast.makeText(this, "无法打开该链接", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            moveTaskToBack(true);
        }
    }

    @Override
    protected void onDestroy() {
        if (activeInstance == this) activeInstance = null;
        dismissUpdateProgressDialog();
        if (updateDownloadReceiver != null) {
            try {
                unregisterReceiver(updateDownloadReceiver);
            } catch (Exception ignored) {
            }
            updateDownloadReceiver = null;
        }
        mainHandler.removeCallbacksAndMessages(null);
        if (webView != null) {
            webView.removeJavascriptInterface("DeskControlApp");
            webView.removeJavascriptInterface("DeskControlAndroidHost");
            webView.destroy();
            webView = null;
        }
        stopService(new Intent(this, ScreenCaptureService.class));
        super.onDestroy();
    }
}
