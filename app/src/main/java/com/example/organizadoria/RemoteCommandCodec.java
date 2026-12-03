package com.example.organizadoria;

import com.google.gson.*;
import com.example.organizadoria.financeiro.domain.*;
import java.math.RoundingMode;
import java.util.*;

/** JSON da IA é entrada não confiável: valida o contrato inteiro antes de gravar. */
public final class RemoteCommandCodec {
    private RemoteCommandCodec(){}
    /** A IA devolveu [] (fora do escopo ou faltou informação): não é falha, só não há nada a gravar. */
    public static final class NadaParaRegistrar extends IllegalArgumentException{
        NadaParaRegistrar(){super("Não encontrei nada para registrar. Eu entendo gastos, ganhos, compromissos e investimentos, com valor quando houver. Ex.: \"gastei 80 no presente\".");}
    }
    // O prompt e a escolha do modelo ficam no proxy (proxy/lib/prompt.js): o app só valida a resposta.
    public static List<OrganizerCommand> parse(String raw,String today){
        String clean=raw.trim();if(clean.startsWith("```"))clean=clean.replaceFirst("^```(?:json)?\\s*","").replaceFirst("\\s*```$","");
        JsonElement root=new JsonParser().parse(clean);
        if(root.isJsonArray() && root.getAsJsonArray().size()==0)throw new NadaParaRegistrar();
        if(!root.isJsonArray() || root.getAsJsonArray().size()>20)throw new IllegalArgumentException("A resposta deve conter de 1 a 20 ações.");
        List<OrganizerCommand> out=new ArrayList<>();
        for(JsonElement element:root.getAsJsonArray()){
            if(!element.isJsonObject())throw new IllegalArgumentException("Ação inválida na resposta.");JsonObject obj=element.getAsJsonObject();
            OrganizerCommand c=new OrganizerCommand(OrganizerCommand.Action.valueOf(string(obj,"acao","").toUpperCase(Locale.ROOT)));
            c.title=string(obj,"descricao","");c.date=string(obj,"data",today);c.time=string(obj,"horario","09:00");FinanceEngine.date(c.date);
            c.endDate=string(obj,"data_fim",null);if(c.endDate!=null)FinanceEngine.date(c.endDate);
            if(obj.has("valor")&&!obj.get("valor").isJsonNull()){c.amount=obj.get("valor").getAsBigDecimal().setScale(2,RoundingMode.UNNECESSARY).movePointRight(2).longValueExact();c.amountSpecified=true;}
            if(c.amount<0)throw new IllegalArgumentException("Valor negativo na resposta.");
            if(obj.has("dia")&&!obj.get("dia").isJsonNull())c.day=obj.get("dia").getAsBigDecimal().intValueExact();
            if(obj.has("meses")&&!obj.get("meses").isJsonNull())c.months=obj.get("meses").getAsBigDecimal().intValueExact();
            if(obj.has("taxa_anual")&&!obj.get("taxa_anual").isJsonNull())c.annualRate=obj.get("taxa_anual").getAsDouble();
            if(obj.has("percentual")&&!obj.get("percentual").isJsonNull()){
                c.percent=true;c.basisPoints=obj.get("percentual").getAsBigDecimal().movePointRight(2).intValueExact();Money.percent(0,c.basisPoints);
            }
            c.partial=obj.has("parcial")&&!obj.get("parcial").isJsonNull()&&obj.get("parcial").getAsBoolean();
            // Rede de segurança: se a IA marcar como realizado algo com data futura, vira previsão em vez de erro.
            if(c.date.compareTo(today)>0){
                if(c.action==OrganizerCommand.Action.EXPENSE)c.action=OrganizerCommand.Action.PLAN_EXPENSE;
                else if(c.action==OrganizerCommand.Action.CONTRIBUTION)c.action=OrganizerCommand.Action.PLAN_CONTRIBUTION;
            }
            out.add(c);
        }
        return out;
    }
    private static String string(JsonObject obj,String key,String fallback){return obj.has(key)&&!obj.get(key).isJsonNull()?obj.get(key).getAsString():fallback;}
}