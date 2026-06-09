package com.nuclear.paut.service;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.nuclear.paut.protocol.PautMessage;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public class DataBridgeService {

    private static final Logger logger = LoggerFactory.getLogger(DataBridgeService.class);
    private static final DataBridgeService INSTANCE = new DataBridgeService();

    private final Set<ChannelHandlerContext> wsChannels = ConcurrentHashMap.newKeySet();
    private final Gson gson = new Gson();

    private DataBridgeService() {
    }

    public static DataBridgeService getInstance() {
        return INSTANCE;
    }

    public void addChannel(ChannelHandlerContext ctx) {
        wsChannels.add(ctx);
        logger.debug("WebSocket channel added: {}, total: {}", ctx.channel().id().asShortText(), wsChannels.size());
    }

    public void removeChannel(ChannelHandlerContext ctx) {
        wsChannels.remove(ctx);
        logger.debug("WebSocket channel removed: {}, total: {}", ctx.channel().id().asShortText(), wsChannels.size());
    }

    public void broadcastAscan(PautMessage msg) {
        JsonObject json = new JsonObject();
        json.addProperty("type", "ascan");
        json.addProperty("seq", msg.getSequenceNumber());
        json.addProperty("encoderX", msg.getEncoderX());
        json.addProperty("encoderY", msg.getEncoderY());
        json.addProperty("sampleRate", msg.getSampleRate());
        json.addProperty("sampleCount", msg.getSampleCount());
        json.addProperty("peakAmplitude", Short.toUnsignedInt(msg.getPeakAmplitude()));
        json.addProperty("peakIndex", msg.getPeakIndex());

        JsonArray ampArray = new JsonArray();
        short[] amplitudes = msg.getAmplitudes();
        for (short amp : amplitudes) {
            ampArray.add(amp & 0xFFFF);
        }
        json.add("amplitudes", ampArray);

        String jsonStr = gson.toJson(json);
        TextWebSocketFrame frame = new TextWebSocketFrame(jsonStr);

        wsChannels.removeIf(ctx -> {
            try {
                if (ctx.channel().isActive()) {
                    ctx.writeAndFlush(frame.retainedDuplicate());
                    return false;
                } else {
                    return true;
                }
            } catch (Exception e) {
                logger.warn("Failed to write to WebSocket channel {}, removing", ctx.channel().id().asShortText(), e);
                return true;
            }
        });
    }

    public int getChannelCount() {
        return wsChannels.size();
    }
}
