package com.deskcontrol.app;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * User-enabled accessibility service used only as the remote input actuator.
 * It reads the focused editable node for text entry and dispatches gestures.
 */
public class DeskControlAccessibilityService extends AccessibilityService {
    private static volatile DeskControlAccessibilityService instance;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean pressing = false;
    private long pressStart = 0;
    private float lastX = 0;
    private float lastY = 0;
    private Path dragPath;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // No screen content is harvested. Accessibility is used for remote input only.
    }

    @Override
    public void onInterrupt() {
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        super.onDestroy();
    }

    public static boolean isReady() {
        return instance != null;
    }

    public static void dispatchJson(String raw) {
        DeskControlAccessibilityService service = instance;
        if (service == null || raw == null) return;
        try {
            JSONObject data = new JSONObject(raw);
            int type = data.optInt("type", -1);
            float x = (float) data.optDouble("x", 0);
            float y = (float) data.optDouble("y", 0);
            float amount = (float) data.optDouble("amount", 0);
            JSONArray keys = data.optJSONArray("key");
            String key = "";
            if (keys != null && keys.length() > 0) key = keys.optString(0, "");
            if (keys == null && data.has("key")) key = data.optString("key", "");
            service.handle(type, x, y, amount, key);
        } catch (Exception ignored) {
        }
    }

    private int width() {
        return Math.max(1, getResources().getDisplayMetrics().widthPixels);
    }

    private int height() {
        return Math.max(1, getResources().getDisplayMetrics().heightPixels);
    }

    private float px(float normalizedX) {
        return Math.max(0f, Math.min(width() - 1f, normalizedX / 1000f * width()));
    }

    private float py(float normalizedY) {
        return Math.max(0f, Math.min(height() - 1f, normalizedY / 1000f * height()));
    }

    private void handle(int type, float nx, float ny, float amount, String key) {
        // Enum values mirror BilldDeskBehaviorEnum in the shared client protocol.
        if (type == 2) { // pressButtonLeft: begin collecting a stroke
            pressing = true;
            pressStart = System.currentTimeMillis();
            lastX = px(nx);
            lastY = py(ny);
            dragPath = new Path();
            dragPath.moveTo(lastX, lastY);
            return;
        }
        if (type == 0 || type == 1) { // mouseMove / mouseDrag
            float x = px(nx);
            float y = py(ny);
            if (pressing && dragPath != null) {
                dragPath.lineTo(x, y);
            }
            lastX = x;
            lastY = y;
            return;
        }
        if (type == 4) { // releaseButtonLeft: dispatch tap or swipe
            if (!pressing) return;
            pressing = false;
            long elapsed = Math.max(1, System.currentTimeMillis() - pressStart);
            float x = px(nx);
            float y = py(ny);
            if (dragPath == null) dragPath = new Path();
            dragPath.lineTo(x, y);
            int duration = (int) Math.max(40, Math.min(1800, elapsed));
            dispatchSingle(dragPath, duration);
            dragPath = null;
            lastX = x;
            lastY = y;
            return;
        }
        if (type == 5) { // pressButtonRight: long press at last point
            float x = nx > 0 ? px(nx) : lastX;
            float y = ny > 0 ? py(ny) : lastY;
            Path p = new Path();
            p.moveTo(x, y);
            dispatchSingle(p, 620);
            lastX = x;
            lastY = y;
            return;
        }
        if (type == 6) { // setPosition
            lastX = px(nx);
            lastY = py(ny);
            return;
        }
        if (type == 7) { // doubleClick
            float x = nx > 0 ? px(nx) : lastX;
            float y = ny > 0 ? py(ny) : lastY;
            dispatchTap(x, y);
            mainHandler.postDelayed(() -> dispatchTap(x, y), 130);
            return;
        }
        if (type == 8) { // leftClick
            float x = nx > 0 ? px(nx) : lastX;
            float y = ny > 0 ? py(ny) : lastY;
            dispatchTap(x, y);
            lastX = x;
            lastY = y;
            return;
        }
        if (type == 9) { // rightClick: long press
            float x = nx > 0 ? px(nx) : lastX;
            float y = ny > 0 ? py(ny) : lastY;
            Path p = new Path();
            p.moveTo(x, y);
            dispatchSingle(p, 620);
            return;
        }
        if (type >= 10 && type <= 13) { // scrollDown/Up/Left/Right
            float x = nx > 0 ? px(nx) : width() * 0.5f;
            float y = ny > 0 ? py(ny) : height() * 0.5f;
            // 手机端滚轮速度档位会发送 3/6/9/12/18 步（标准 6 步为 1×）；
            // 桌面端原始滚轮增量（如 100）或旧协议缺省值按 1× 处理，保持原行为。
            float speed = amount >= 1f && amount <= 18f ? amount / 6f : 1f;
            speed = Math.max(0.5f, Math.min(3f, speed));
            float distance = Math.max(120f, Math.min(width(), height()) * 0.36f) * speed;
            long duration = Math.max(120L, Math.round(320f / speed));
            float endX = x;
            float endY = y;
            Path p = new Path();
            p.moveTo(x, y);
            if (type == 10) endY = y - distance; // content scrolls down
            if (type == 11) endY = y + distance;
            if (type == 12) endX = x - distance; // content moves right
            if (type == 13) endX = x + distance;
            endX = Math.max(0f, Math.min(width() - 1f, endX));
            endY = Math.max(0f, Math.min(height() - 1f, endY));
            if (Math.abs(endX - x) < 1f && Math.abs(endY - y) < 1f) return;
            p.lineTo(endX, endY);
            dispatchSingle(p, duration);
            return;
        }
        if (type == 14) { // keyboardType: append literal text to focused editor
            appendText(key);
            return;
        }
        if (type == 15) { // keyboardPressKey
            handleKey(key);
        }
    }

    private void dispatchSingle(Path path, long duration) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return;
        try {
            GestureDescription.StrokeDescription stroke =
                    new GestureDescription.StrokeDescription(path, 0, Math.max(1, duration));
            GestureDescription gesture = new GestureDescription.Builder().addStroke(stroke).build();
            dispatchGesture(gesture, null, mainHandler);
        } catch (Exception ignored) {
        }
    }

    private void dispatchTap(float x, float y) {
        Path p = new Path();
        p.moveTo(x, y);
        dispatchSingle(p, 55);
    }

    private AccessibilityNodeInfo focusedEditable() {
        try {
            AccessibilityNodeInfo focused = findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
            if (focused != null && focused.isEditable()) return focused;
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return null;
            java.util.ArrayDeque<AccessibilityNodeInfo> queue = new java.util.ArrayDeque<>();
            queue.add(root);
            while (!queue.isEmpty()) {
                AccessibilityNodeInfo node = queue.poll();
                if (node == null) continue;
                if (node.isFocused() && node.isEditable()) return node;
                for (int i = 0; i < node.getChildCount(); i++) {
                    AccessibilityNodeInfo child = node.getChild(i);
                    if (child != null) queue.add(child);
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private void appendText(String text) {
        if (text == null || text.isEmpty()) return;
        AccessibilityNodeInfo node = focusedEditable();
        if (node == null) return;
        CharSequence existing = node.getText();
        String next = (existing == null ? "" : existing.toString()) + text;
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, next);
        node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
    }

    private void backspace() {
        AccessibilityNodeInfo node = focusedEditable();
        if (node == null) return;
        CharSequence existing = node.getText();
        if (existing == null || existing.length() == 0) return;
        String next = existing.toString();
        int cut = next.offsetByCodePoints(next.length(), -1);
        next = next.substring(0, cut);
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, next);
        node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
    }

    private void handleKey(String rawKey) {
        if (rawKey == null || rawKey.isEmpty()) return;
        String key = rawKey;
        if ("Space".equalsIgnoreCase(key)) {
            appendText(" ");
        } else if ("Backspace".equalsIgnoreCase(key) || "Delete".equalsIgnoreCase(key)) {
            backspace();
        } else if ("Enter".equalsIgnoreCase(key) || "Return".equalsIgnoreCase(key)) {
            appendText("\n");
        } else if ("Back".equalsIgnoreCase(key) || "BrowserBack".equalsIgnoreCase(key) || "Escape".equalsIgnoreCase(key)) {
            performGlobalAction(GLOBAL_ACTION_BACK);
        } else if ("Home".equalsIgnoreCase(key) || "BrowserHome".equalsIgnoreCase(key)) {
            performGlobalAction(GLOBAL_ACTION_HOME);
        } else if ("Tab".equalsIgnoreCase(key)) {
            appendText("\t");
        } else if (key.length() == 1) {
            appendText(key);
        } else if (key.startsWith("Num") && key.length() == 4) {
            appendText(key.substring(3));
        }
    }
}
