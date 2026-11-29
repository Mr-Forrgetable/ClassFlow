package com.classflow.app;

import android.app.Activity;
import android.content.Intent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "EduPortal")
public class EduPortalPlugin extends Plugin {

    @PluginMethod
    public void openPortal(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("URL is required");
            return;
        }
        Intent intent = new Intent(getContext(), EduPortalActivity.class);
        intent.putExtra(EduPortalActivity.EXTRA_URL, url.trim());
        startActivityForResult(call, intent, "handlePortalResult");
    }

    @ActivityCallback
    private void handlePortalResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            String html = EduPortalActivity.consumeCapturedHtml();
            if (html == null) {
                html = result.getData().getStringExtra(EduPortalActivity.EXTRA_HTML);
            }
            ret.put("html", html != null ? html : "");
            ret.put("cancelled", false);
        } else {
            ret.put("cancelled", true);
        }
        call.resolve(ret);
    }
}
