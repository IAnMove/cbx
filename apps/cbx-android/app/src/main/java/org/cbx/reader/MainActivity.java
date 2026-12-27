package org.cbx.reader;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Envuelve el lector web. Todo se sirve desde los recursos de la app con un origen
 * local (https://cbx.local), sin permiso de Internet.
 */
public class MainActivity extends Activity {
    private static final String ORIGEN = "https://cbx.local/";
    private static final int ELEGIR = 1;

    private final Map<String, Uri> entradas = new ConcurrentHashMap<>();
    private WebView web;
    private ValueCallback<Uri[]> selector;
    private boolean lista;
    private String pendiente;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        // Solo en compilaciones de depuración.
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        FrameLayout marco = new FrameLayout(this);
        marco.setBackgroundColor(getColor(R.color.fondo));
        marco.addView(web);
        // Android 15 dibuja bajo las barras del sistema: se reserva su espacio.
        marco.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
        setContentView(marco);
        web.setBackgroundColor(getColor(R.color.fondo));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true); // respeta la etiqueta viewport: sin esto Android infla los textos
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new Selector());

        String libro = estado == null ? recibir(getIntent()) : null;
        web.loadUrl(ORIGEN + "index.html" + (libro == null ? "" : "?abrir=" + Uri.encode(libro)));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String libro = recibir(intent);
        if (libro == null) return;
        if (lista) abrir(libro);
        else pendiente = libro;
    }

    private void abrir(String libro) {
        web.evaluateJavascript("window.cbxAbrir && cbxAbrir(" + JSONObject.quote(ORIGEN + libro) + ")", null);
    }

    /** Registra el archivo recibido y devuelve su ruta local, estable para no duplicarlo en la biblioteca. */
    @SuppressWarnings("deprecation")
    private String recibir(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return null;
        Uri uri = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData()
                : Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : null;
        if (uri == null) return null;
        // Solo contenido compartido por otras apps: nunca rutas internas de esta.
        if (!"content".equals(uri.getScheme())) {
            Toast.makeText(this, "No se puede abrir este archivo.", Toast.LENGTH_LONG).show();
            return null;
        }
        String nombre = "comic.cbx";
        long peso = 0;
        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), t = c.getColumnIndex(OpenableColumns.SIZE);
                if (n >= 0 && c.getString(n) != null) nombre = c.getString(n);
                if (t >= 0) peso = c.getLong(t);
            }
        } catch (RuntimeException e) {
            // Algunas apps no informan del nombre: se usa el genérico.
        }
        String ruta = "entrada/" + peso + "/" + Uri.encode(nombre);
        entradas.put("entrada/" + peso + "/" + nombre, uri);
        return ruta;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.cbxAtras && cbxAtras())", r -> {
            if (!"true".equals(r)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause(); // detiene música y animaciones
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int peticion, int resultado, Intent datos) {
        super.onActivityResult(peticion, resultado, datos);
        if (peticion != ELEGIR || selector == null) return;
        selector.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, datos));
        selector = null;
    }

    private class Selector extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (selector != null) selector.onReceiveValue(null);
            selector = cb;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try {
                startActivityForResult(i, ELEGIR);
            } catch (RuntimeException e) {
                selector = null;
                return false;
            }
            return true;
        }
    }

    private class Cliente extends WebViewClient {
        @Override
        public void onPageFinished(WebView v, String url) {
            lista = true;
            if (pendiente != null) {
                abrir(pendiente);
                pendiente = null;
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !r.getUrl().toString().startsWith(ORIGEN);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!"cbx.local".equals(u.getHost())) return null;
            String ruta = u.getPath() == null ? "" : u.getPath().substring(1);
            try {
                Uri libro = entradas.get(ruta);
                InputStream datos = libro != null ? getContentResolver().openInputStream(libro) : getAssets().open(ruta.isEmpty() ? "index.html" : ruta);
                return respuesta(200, "OK", tipo(ruta), datos);
            } catch (IOException | RuntimeException e) {
                return respuesta(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
            }
        }
    }

    private static WebResourceResponse respuesta(int codigo, String razon, String tipo, InputStream datos) {
        boolean texto = tipo.startsWith("text/") || tipo.endsWith("json");
        return new WebResourceResponse(tipo, texto ? "utf-8" : null, codigo, razon, java.util.Collections.singletonMap("Cache-Control", "no-cache"), datos);
    }

    private static String tipo(String r) {
        if (r.isEmpty() || r.endsWith(".html")) return "text/html";
        if (r.endsWith(".js")) return "text/javascript";
        if (r.endsWith(".css")) return "text/css";
        if (r.endsWith(".json") || r.endsWith(".webmanifest")) return "application/json";
        if (r.endsWith(".png")) return "image/png";
        if (r.endsWith(".svg")) return "image/svg+xml";
        if (r.endsWith(".jpg")) return "image/jpeg";
        return "application/octet-stream";
    }
}
