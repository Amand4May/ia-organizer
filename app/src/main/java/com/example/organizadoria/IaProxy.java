package com.example.organizadoria;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.gson.JsonObject;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import retrofit2.Call;
import retrofit2.Response;
import retrofit2.Retrofit;
import retrofit2.converter.gson.GsonConverterFactory;
import retrofit2.http.Body;
import retrofit2.http.Header;
import retrofit2.http.POST;

/**
 * Fala com o proxy do Cogni em vez de chamar o Groq direto.
 * O app não guarda chave nem prompt: manda a frase e o token do Firebase Auth,
 * e o servidor confere o login, aplica o limite diário e escolhe o modelo.
 */
public final class IaProxy {
    private IaProxy() {}

    public interface Resultado {
        void ok(String content);
        void erro(String mensagem);
    }

    private interface Api {
        @POST("api/organizar")
        Call<JsonObject> organizar(@Header("Authorization") String token, @Body JsonObject corpo);
    }

    public static boolean configurado() {
        return !BuildConfig.PROXY_URL.trim().isEmpty();
    }

    /** Envia a frase e devolve um cancelador (para quando a tela fecha). */
    public static Runnable enviar(String texto, String hoje, String area, Resultado resultado) {
        AtomicBoolean cancelado = new AtomicBoolean(false);
        AtomicReference<Call<JsonObject>> chamada = new AtomicReference<>();
        Runnable cancelar = () -> {
            cancelado.set(true);
            Call<JsonObject> c = chamada.get();
            if (c != null) c.cancel();
        };
        FirebaseUser usuario = FirebaseAuth.getInstance().getCurrentUser();
        if (usuario == null) {
            resultado.erro("Sua sessão expirou. Entre novamente.");
            return cancelar;
        }
        usuario.getIdToken(false).addOnCompleteListener(tarefa -> {
            if (cancelado.get()) return;
            if (!tarefa.isSuccessful() || tarefa.getResult() == null || tarefa.getResult().getToken() == null) {
                resultado.erro("Não foi possível confirmar seu login. Tente novamente.");
                return;
            }
            JsonObject corpo = new JsonObject();
            corpo.addProperty("texto", texto);
            corpo.addProperty("hoje", hoje);
            corpo.addProperty("area", area);
            String base = BuildConfig.PROXY_URL.trim();
            if (!base.endsWith("/")) base += "/";
            Api api = new Retrofit.Builder().baseUrl(base)
                    .addConverterFactory(GsonConverterFactory.create()).build().create(Api.class);
            Call<JsonObject> c = api.organizar("Bearer " + tarefa.getResult().getToken(), corpo);
            chamada.set(c);
            c.enqueue(new retrofit2.Callback<JsonObject>() {
                @Override public void onResponse(Call<JsonObject> call, Response<JsonObject> resposta) {
                    if (call.isCanceled() || cancelado.get()) return;
                    JsonObject json = resposta.body();
                    if (resposta.isSuccessful() && json != null && json.has("content") && !json.get("content").isJsonNull()) {
                        resultado.ok(json.get("content").getAsString());
                    } else if (resposta.code() == 429) {
                        resultado.erro("Você atingiu o limite de comandos de hoje. Seu texto foi preservado.");
                    } else if (resposta.code() == 401) {
                        resultado.erro("Sua sessão expirou. Entre novamente.");
                    } else if (resposta.code() == 503) {
                        resultado.erro("A IA está indisponível agora. Tente de novo em alguns minutos; seu texto foi preservado.");
                    } else {
                        resultado.erro("A IA não respondeu corretamente (HTTP " + resposta.code() + "). Seu texto foi preservado.");
                    }
                }
                @Override public void onFailure(Call<JsonObject> call, Throwable falha) {
                    if (!call.isCanceled() && !cancelado.get()) resultado.erro("Não foi possível conectar à IA. Seu texto foi preservado.");
                }
            });
        });
        return cancelar;
    }
}
