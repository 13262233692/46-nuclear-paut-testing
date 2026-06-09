package com.nuclear.paut.service;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.nuclear.paut.protocol.PautMessage;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

public class DataBridgeService {

    private static final Logger logger = LoggerFactory.getLogger(DataBridgeService.class);
    private static final DataBridgeService INSTANCE = new DataBridgeService();

    private static final int RING_BUFFER_CAPACITY = 8192;

    private final Map<ChannelHandlerContext, ClientFlowState> clients = new ConcurrentHashMap<>();
    private final Gson gson = new Gson();

    private final PautMessage[] ringBuffer = new PautMessage[RING_BUFFER_CAPACITY];
    private final AtomicLong writeIndex = new AtomicLong(0);
    private volatile long readWindowStart = 0;

    private static class ClientFlowState {
        volatile int credit = 0;
        volatile long lastServedIndex = -1;
        volatile boolean overflowed = false;

        final ChannelHandlerContext ctx;

        ClientFlowState(ChannelHandlerContext ctx) {
            this.ctx = ctx;
        }
    }

    private DataBridgeService() {
    }

    public static DataBridgeService getInstance() {
        return INSTANCE;
    }

    public void addChannel(ChannelHandlerContext ctx) {
        ClientFlowState state = new ClientFlowState(ctx);
        state.lastServedIndex = writeIndex.get() - 1;
        clients.put(ctx, state);
        logger.info("WebSocket client registered: {}, total: {}", ctx.channel().id().asShortText(), clients.size());
    }

    public void removeChannel(ChannelHandlerContext ctx) {
        clients.remove(ctx);
        logger.info("WebSocket client removed: {}, total: {}", ctx.channel().id().asShortText(), clients.size());
    }

    public void addCredit(ChannelHandlerContext ctx, int windowSize) {
        ClientFlowState state = clients.get(ctx);
        if (state != null) {
            state.credit += windowSize;
            logger.debug("Credit added for {}: +{} -> {}, serving from index {}",
                    ctx.channel().id().asShortText(), windowSize, state.credit, state.lastServedIndex);
            flushToClient(state);
        }
    }

    public void enqueueAscan(PautMessage msg) {
        long idx = writeIndex.getAndIncrement();
        int bufIdx = (int) (idx % RING_BUFFER_CAPACITY);
        ringBuffer[bufIdx] = msg;

        if (idx - readWindowStart >= RING_BUFFER_CAPACITY) {
            readWindowStart = idx - RING_BUFFER_CAPACITY + 1;
        }

        for (ClientFlowState state : clients.values()) {
            try {
                flushToClient(state);
            } catch (Exception e) {
                logger.warn("Error flushing to client {}, will remove", state.ctx.channel().id().asShortText(), e);
                clients.remove(state.ctx);
            }
        }
    }

    private void flushToClient(ClientFlowState state) {
        if (state.credit <= 0) return;
        if (!state.ctx.channel().isActive()) {
            clients.remove(state.ctx);
            return;
        }

        long currentWrite = writeIndex.get();
        long start = state.lastServedIndex + 1;

        if (start < readWindowStart) {
            long gap = readWindowStart - start;
            if (!state.overflowed) {
                logger.warn("Client {} missed {} frames due to ring buffer overflow, resynchronizing",
                        state.ctx.channel().id().asShortText(), gap);
                state.overflowed = true;
            }
            start = readWindowStart;
        } else {
            state.overflowed = false;
        }

        if (start >= currentWrite) return;

        long available = currentWrite - start;
        long toSend = Math.min(available, state.credit);
        if (toSend <= 0) return;

        List<TextWebSocketFrame> frames = new ArrayList<>((int) toSend);
        for (long i = start; i < start + toSend; i++) {
            int bufIdx = (int) (i % RING_BUFFER_CAPACITY);
            PautMessage msg = ringBuffer[bufIdx];
            if (msg != null) {
                frames.add(serializeAscan(msg));
            }
        }

        for (TextWebSocketFrame frame : frames) {
            try {
                if (state.ctx.channel().isWritable()) {
                    state.ctx.write(frame.retainedDuplicate());
                } else {
                    state.ctx.writeAndFlush(frame.retainedDuplicate());
                }
            } catch (Exception e) {
                logger.warn("Write failed for client {}, removing", state.ctx.channel().id().asShortText(), e);
                clients.remove(state.ctx);
                return;
            }
        }

        try {
            state.ctx.flush();
        } catch (Exception e) {
            logger.warn("Flush failed for client {}, removing", state.ctx.channel().id().asShortText(), e);
            clients.remove(state.ctx);
            return;
        }

        state.credit -= (int) toSend;
        state.lastServedIndex = start + toSend - 1;

        logger.debug("Flushed {} frames to client {}, credit remaining: {}, lastServed: {}",
                toSend, state.ctx.channel().id().asShortText(), state.credit, state.lastServedIndex);
    }

    private TextWebSocketFrame serializeAscan(PautMessage msg) {
        JsonObject json = new JsonObject();
        json.addProperty("type", "ascan");
        json.addProperty("seq", msg.getSequenceNumber());
        json.addProperty("encoderX", msg.getEncoderX());
        json.addProperty("encoderY", msg.getEncoderY());
        json.addProperty("sampleRate", msg.getSampleRate());
        json.addProperty("sampleCount", msg.getSampleCount());
        json.addProperty("peakAmplitude", Short.toUnsignedInt(msg.getPeakAmplitude()));
        json.addProperty("peakIndex", msg.getPeakIndex());

        JsonArray ampArray = new JsonArray(msg.getSampleCount());
        short[] amplitudes = msg.getAmplitudes();
        for (short amp : amplitudes) {
            ampArray.add(amp & 0xFFFF);
        }
        json.add("amplitudes", ampArray);

        return new TextWebSocketFrame(gson.toJson(json));
    }

    public int getClientCount() {
        return clients.size();
    }

    public long getRingBufferWriteIndex() {
        return writeIndex.get();
    }
}
