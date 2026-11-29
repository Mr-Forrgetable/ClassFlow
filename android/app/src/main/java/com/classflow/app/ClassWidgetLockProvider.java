package com.classflow.app;

/**
 * 荣耀锁屏小组件（keyguard_panel）。
 *
 * 复用「下节课」小组件的渲染与数据逻辑，仅通过独立的 receiver +
 * 荣耀私有 meta-data 注册到 MagicOS 的锁屏小组件面板：
 *   - android.appwidget.honor.provider -> @xml/widget_lock_info
 *   - com.hihonor.widget.type = keyguard_panel
 *
 * 锁屏面板要求小组件运行在独立进程（:widgetProvider），见 AndroidManifest。
 */
public class ClassWidgetLockProvider extends ClassWidgetNextProvider {
}
