package com.deskcontrol.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.view.Display;
import android.view.WindowManager;
import android.app.Activity;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;

/**
 * Foreground MediaProjection capture service.
 *
 * Frames are JPEG-encoded at a modest rate and handed to the WebView canvas;
 * the existing WebRTC sender then transmits the canvas MediaStreamTrack.
 * This avoids shipping a second native WebRTC stack.
 */
public class ScreenCaptureService extends Service {
    public static final String ACTION_START = "com.deskcontrol.app.action.START_CAPTURE";
    public static final String ACTION_STOP = "com.deskcontrol.app.action.STOP_CAPTURE";
    public static final String EXTRA_RESULT_CODE = "resultCode";
    public static final String EXTRA_RESULT_DATA = "resultData";
    private static final String CHANNEL_ID = "deskcontrol_screen_capture";
    private static final int NOTIFICATION_ID = 47011;
    private static final long MIN_FRAME_INTERVAL_MS = 150;
    private static final int MAX_JPEG_EDGE = 960;

    public static volatile boolean isRunning = false;
    public static volatile int frameWidth = 0;
    public static volatile int frameHeight = 0;
    public static volatile int framesSent = 0;

    private MediaProjection mediaProjection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private long lastFrameAt = 0;
    private int lastHash = 0;
    private boolean processing = false;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "DeskControl 屏幕共享", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Android 被控模式的屏幕采集与远程协助状态");
            nm.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 5, open, flags);
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder = new Notification.Builder(this, CHANNEL_ID);
        } else {
            builder = new Notification.Builder(this);
        }
        return builder
                .setSmallIcon(android.R.drawable.ic_menu_camera)
                .setContentTitle("DeskControl 正在共享屏幕")
                .setContentText("返回 DeskControl 可随时停止被控")
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopCapture();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (intent == null || intent.getAction() == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (isRunning) {
            // A new MediaProjection token is still one-time; replace the old session.
            stopCapture();
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForeground(NOTIFICATION_ID, buildNotification());
            } else {
                startForeground(NOTIFICATION_ID, buildNotification());
            }
            int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED);
            Intent data = intent.getParcelableExtra(EXTRA_RESULT_DATA);
            if (resultCode != Activity.RESULT_OK || data == null) {
                stopSelf();
                return START_NOT_STICKY;
            }
            MediaProjectionManager manager =
                    (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            mediaProjection = manager.getMediaProjection(resultCode, data);
            if (mediaProjection == null) {
                stopSelf();
                return START_NOT_STICKY;
            }
            captureThread = new HandlerThread("DeskControlScreenCapture");
            captureThread.start();
            captureHandler = new Handler(captureThread.getLooper());
            mediaProjection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    stopSelf();
                }
            }, captureHandler);
            lastHash = 0;
            processing = false;
            isRunning = true;
            framesSent = 0;
            startReader();
            return START_NOT_STICKY;
        } catch (Exception error) {
            isRunning = false;
            stopSelf();
            return START_NOT_STICKY;
        }
    }

    private Point displaySize() {
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        Point size = new Point();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            android.graphics.Rect bounds = wm.getCurrentWindowMetrics().getBounds();
            size.set(bounds.width(), bounds.height());
        } else {
            wm.getDefaultDisplay().getRealSize(size);
        }
        if (size.x <= 0 || size.y <= 0) {
            DisplayMetricsCompat fallback = new DisplayMetricsCompat();
            size.set(fallback.width, fallback.height);
        }
        // The virtual display uses the current orientation's physical pixel bounds.
        return size;
    }

    private static class DisplayMetricsCompat {
        final int width = Math.max(1, android.content.res.Resources.getSystem().getDisplayMetrics().widthPixels);
        final int height = Math.max(1, android.content.res.Resources.getSystem().getDisplayMetrics().heightPixels);
    }

    private void startReader() {
        if (mediaProjection == null || captureHandler == null) return;
        try {
            Point size = displaySize();
            int width = size.x;
            int height = size.y;
            int density = getResources().getDisplayMetrics().densityDpi;
            imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
            imageReader.setOnImageAvailableListener(this::onImageAvailable, captureHandler);
            virtualDisplay = mediaProjection.createVirtualDisplay(
                    "DeskControlScreen", width, height, density,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                    imageReader.getSurface(), null, captureHandler);
        } catch (Exception error) {
            isRunning = false;
        }
    }

    private void onImageAvailable(ImageReader reader) {
        Image image = null;
        try {
            image = reader.acquireLatestImage();
            if (image == null || processing) return;
            long now = System.currentTimeMillis();
            if (now - lastFrameAt < MIN_FRAME_INTERVAL_MS) return;
            lastFrameAt = now;
            processing = true;
            Image.Plane plane = image.getPlanes()[0];
            int width = image.getWidth();
            int height = image.getHeight();
            int rowStride = plane.getRowStride();
            int pixelStride = plane.getPixelStride();
            java.nio.ByteBuffer buffer = plane.getBuffer();
            Bitmap raw = Bitmap.createBitmap(rowStride / Math.max(1, pixelStride), height, Bitmap.Config.ARGB_8888);
            raw.copyPixelsFromBuffer(buffer);
            image.close();
            image = null;
            if (raw.getWidth() != width) raw = Bitmap.createBitmap(raw, 0, 0, width, height);

            float scale = Math.min(1f, MAX_JPEG_EDGE / (float) Math.max(width, height));
            int outW = Math.max(2, Math.round(width * scale));
            int outH = Math.max(2, Math.round(height * scale));
            Bitmap output = scale < 1f ? Bitmap.createScaledBitmap(raw, outW, outH, true) : raw;
            ByteArrayOutputStream stream = new ByteArrayOutputStream(65536);
            output.compress(Bitmap.CompressFormat.JPEG, 52, stream);
            byte[] jpeg = stream.toByteArray();
            int hash = Arrays.hashCode(jpeg);
            if (hash != lastHash) {
                lastHash = hash;
                frameWidth = outW;
                frameHeight = outH;
                framesSent += 1;
                String encoded = Base64.encodeToString(jpeg, Base64.NO_WRAP);
                MainActivity.deliverFrame(encoded, outW, outH);
            }
            if (output != raw) output.recycle();
            raw.recycle();
        } catch (Exception ignored) {
        } finally {
            if (image != null) {
                try {
                    image.close();
                } catch (Exception ignored) {
                }
            }
            processing = false;
        }
    }

    private void stopCapture() {
        isRunning = false;
        try {
            if (virtualDisplay != null) virtualDisplay.release();
        } catch (Exception ignored) {
        }
        virtualDisplay = null;
        try {
            if (imageReader != null) imageReader.close();
        } catch (Exception ignored) {
        }
        imageReader = null;
        try {
            if (mediaProjection != null) mediaProjection.stop();
        } catch (Exception ignored) {
        }
        mediaProjection = null;
        if (captureThread != null) {
            captureThread.quitSafely();
            captureThread = null;
        }
        captureHandler = null;
        frameWidth = 0;
        frameHeight = 0;
    }

    @Override
    public void onDestroy() {
        stopCapture();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
