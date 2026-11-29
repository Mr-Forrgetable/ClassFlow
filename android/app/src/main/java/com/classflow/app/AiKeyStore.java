package com.classflow.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * 云端 AI 的 API Key 本地存储：用 AndroidKeyStore 的 AES/GCM 加密后再落 SharedPreferences。
 * 明文 Key 只在内存里短暂存在，页面侧始终只拿到掩码。
 */
final class AiKeyStore {

    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "classflow_ai_cloud_key_v1";
    private static final String PREFS = "classflow_ai_secure";
    private static final String PREF_KEY = "cloud_api_key_enc";
    private static final int GCM_TAG_BITS = 128;

    private AiKeyStore() {}

    private static SecretKey getOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
        kg.init(spec);
        return kg.generateKey();
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void save(Context ctx, String plain) throws Exception {
        if (plain == null) plain = "";
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
        byte[] iv = cipher.getIV();
        byte[] enc = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
        byte[] packed = new byte[iv.length + enc.length];
        System.arraycopy(iv, 0, packed, 0, iv.length);
        System.arraycopy(enc, 0, packed, iv.length, enc.length);
        prefs(ctx).edit()
                .putString(PREF_KEY, Base64.encodeToString(packed, Base64.NO_WRAP))
                .apply();
    }

    static String load(Context ctx) throws Exception {
        String stored = prefs(ctx).getString(PREF_KEY, "");
        if (stored == null || stored.isEmpty()) return "";
        byte[] packed = Base64.decode(stored, Base64.NO_WRAP);
        if (packed.length <= 12) return "";
        byte[] iv = new byte[12];
        byte[] enc = new byte[packed.length - 12];
        System.arraycopy(packed, 0, iv, 0, 12);
        System.arraycopy(packed, 12, enc, 0, enc.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
        return new String(cipher.doFinal(enc), StandardCharsets.UTF_8);
    }

    static void clear(Context ctx) {
        prefs(ctx).edit().remove(PREF_KEY).apply();
    }

    static boolean has(Context ctx) {
        try {
            String k = load(ctx);
            return k != null && !k.isEmpty();
        } catch (Exception e) {
            return false;
        }
    }
}
