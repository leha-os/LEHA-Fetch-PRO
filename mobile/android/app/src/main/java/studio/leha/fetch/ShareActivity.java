/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the MIT License.
 */

package studio.leha.fetch;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.URLUtil;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Receive shared text and pass confirmed direct files to Android. */
public final class ShareActivity extends Activity {
    private EditText address;
    private org.json.JSONObject strings;

    private String label(String key) {
        return strings.optString(key, key);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String language = java.util.Locale.getDefault().getLanguage().equals("vi") ? "vi" : "en";
        try (java.io.InputStream input = getAssets().open(language + ".json");
             java.util.Scanner scanner = new java.util.Scanner(input, "UTF-8")) {
            strings = new org.json.JSONObject(scanner.useDelimiter("\\A").next());
        } catch (java.io.IOException | org.json.JSONException error) {
            finish();
            return;
        }
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        view.setPadding(40, 100, 40, 40);
        address = new EditText(this);
        address.setHint(label("address"));
        String text = getIntent().getStringExtra(Intent.EXTRA_TEXT);
        Matcher match = Pattern.compile("https://[^\\s<>]+", Pattern.CASE_INSENSITIVE)
                .matcher(text == null ? "" : text);
        if (match.find()) address.setText(match.group());
        view.addView(address);
        Button download = new Button(this);
        download.setText(label("download"));
        download.setOnClickListener(v -> handle(true));
        view.addView(download);
        Button open = new Button(this);
        open.setText(label("open"));
        open.setOnClickListener(v -> handle(false));
        view.addView(open);
        setContentView(view);
    }

    private void handle(boolean download) {
        try {
            Uri uri = Uri.parse(address.getText().toString().trim());
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null)
                throw new IllegalArgumentException();
            if (download) {
                DownloadManager.Request request = new DownloadManager.Request(uri);
                String name = URLUtil.guessFileName(uri.toString(), null, null)
                        .replaceAll("[^a-zA-Z0-9._-]", "_");
                request.setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS,
                        System.currentTimeMillis() + "-" + name);
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                getSystemService(DownloadManager.class).enqueue(request);
            } else {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            }
            finish();
        } catch (RuntimeException error) {
            Toast.makeText(this, label("error"), Toast.LENGTH_LONG).show();
        }
    }
}
