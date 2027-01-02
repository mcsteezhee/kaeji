package app.kaeji;

import android.os.Bundle;
import android.text.format.DateFormat;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                sayClock(webView);
            }
        });
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (getBridge() != null) sayClock(getBridge().getWebView());
    }

    // Whether the phone shows 24-hour time, which a web page can't see (src/app/clock.js).
    private void sayClock(WebView webView) {
        webView.evaluateJavascript("window.kaejiClock24 = " + DateFormat.is24HourFormat(this) + "; window.dispatchEvent(new Event('kaejiclock'));", null);
    }
}
