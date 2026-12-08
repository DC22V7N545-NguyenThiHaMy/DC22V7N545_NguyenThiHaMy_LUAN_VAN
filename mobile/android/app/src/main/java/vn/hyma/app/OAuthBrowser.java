package vn.hyma.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "OAuthBrowser")
public class OAuthBrowser extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        Uri url = Uri.parse(call.getString("url", ""));
        Uri server = Uri.parse(getBridge().getServerUrl());
        String path = url.getPath();
        if (!"https".equals(url.getScheme()) || !"https".equals(server.getScheme()) || url.getAuthority() == null
                || !url.getAuthority().equalsIgnoreCase(server.getAuthority())
                || !("/api/auth/google/start".equals(path) || "/api/auth/facebook/start".equals(path))
                || url.getQueryParameter("mobile") == null) {
            call.reject("Địa chỉ đăng nhập không hợp lệ.");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("Không tìm thấy trình duyệt để đăng nhập.");
        }
    }
}
