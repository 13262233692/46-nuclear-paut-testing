package com.nuclear.paut.simulator;

import com.nuclear.paut.protocol.PautMessage;
import com.nuclear.paut.util.Crc16;
import io.netty.bootstrap.Bootstrap;
import io.netty.buffer.ByteBuf;
import io.netty.buffer.Unpooled;
import io.netty.channel.Channel;
import io.netty.channel.ChannelFuture;
import io.netty.channel.ChannelInitializer;
import io.netty.channel.EventLoopGroup;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.SocketChannel;
import io.netty.channel.socket.nio.NioSocketChannel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Random;

public class PautSimulator {

    private static final Logger logger = LoggerFactory.getLogger(PautSimulator.class);
    private static final String HOST = "127.0.0.1";
    private static final int PORT = 9000;
    private static final int SAMPLE_COUNT = 512;
    private static final long SAMPLE_RATE = 100_000_000L;
    private static final int FRAME_INTERVAL_MS = 10;
    private static final float X_STEP = 0.5f;
    private static final float Y_STEP = 1.0f;
    private static final float MAX_X = 300.0f;
    private static final float MAX_Y = 50.0f;

    public static void main(String[] args) {
        EventLoopGroup group = new NioEventLoopGroup(1);

        try {
            Bootstrap bootstrap = new Bootstrap();
            bootstrap.group(group)
                    .channel(NioSocketChannel.class)
                    .handler(new ChannelInitializer<SocketChannel>() {
                        @Override
                        protected void initChannel(SocketChannel ch) throws Exception {
                        }
                    });

            ChannelFuture future = bootstrap.connect(HOST, PORT).sync();
            Channel channel = future.channel();
            logger.info("Simulator connected to {}:{}", HOST, PORT);

            Random random = new Random(42);
            long seqNum = 0;
            float encoderX = 0.0f;
            float encoderY = 0.0f;

            boolean hasDefect = random.nextDouble() < 0.3;
            int defectCenter = hasDefect ? random.nextInt(SAMPLE_COUNT / 4, SAMPLE_COUNT * 3 / 4) : 0;
            int defectWidth = hasDefect ? random.nextInt(5, 20) : 0;
            int defectAmplitude = hasDefect ? random.nextInt(20000, 50000) : 0;

            while (channel.isActive()) {
                short[] amplitudes = generateAscan(random, hasDefect, defectCenter, defectWidth, defectAmplitude);

                ByteBuf frameBuf = buildFrame(seqNum, encoderX, encoderY, amplitudes);
                channel.writeAndFlush(frameBuf);

                seqNum++;
                encoderX += X_STEP;
                if (encoderX >= MAX_X) {
                    encoderX = 0.0f;
                    encoderY += Y_STEP;
                    if (encoderY >= MAX_Y) {
                        encoderY = 0.0f;
                    }
                    hasDefect = random.nextDouble() < 0.3;
                    defectCenter = hasDefect ? random.nextInt(SAMPLE_COUNT / 4, SAMPLE_COUNT * 3 / 4) : 0;
                    defectWidth = hasDefect ? random.nextInt(5, 20) : 0;
                    defectAmplitude = hasDefect ? random.nextDouble() * 30000 + 20000 : 0;
                }

                Thread.sleep(FRAME_INTERVAL_MS);
            }

            logger.info("Simulator channel closed");
        } catch (InterruptedException e) {
            logger.error("Simulator interrupted", e);
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            logger.error("Simulator error", e);
        } finally {
            group.shutdownGracefully();
        }
    }

    private static short[] generateAscan(Random random, boolean hasDefect, int defectCenter, int defectWidth, int defectAmplitude) {
        short[] amplitudes = new short[SAMPLE_COUNT];

        for (int i = 0; i < SAMPLE_COUNT; i++) {
            double noise = random.nextGaussian() * 500 + 200;
            int value = (int) noise;

            if (hasDefect) {
                double dist = (i - defectCenter) / (double) defectWidth;
                double gaussian = defectAmplitude * Math.exp(-0.5 * dist * dist);
                value += (int) gaussian;
            }

            if (value < 0) value = 0;
            if (value > 65535) value = 65535;
            amplitudes[i] = (short) value;
        }

        return amplitudes;
    }

    private static ByteBuf buildFrame(long seqNum, float encoderX, float encoderY, short[] amplitudes) {
        int bodySize = 4 + 1 + 4 + 4 + 4 + 2 + 4 + amplitudes.length * 2;
        ByteBuffer buffer = ByteBuffer.allocate(bodySize + 2);
        buffer.order(ByteOrder.BIG_ENDIAN);

        buffer.putInt(PautMessage.MAGIC);
        buffer.put(PautMessage.MSG_TYPE_ASCAN);
        buffer.putInt((int) seqNum);
        buffer.putFloat(encoderX);
        buffer.putFloat(encoderY);
        buffer.putShort((short) amplitudes.length);
        buffer.putInt((int) SAMPLE_RATE);
        for (short amp : amplitudes) {
            buffer.putShort(amp);
        }

        byte[] bodyBytes = buffer.array();
        int crc = Crc16.compute(bodyBytes, 0, bodySize);
        buffer.putShort((short) crc);

        return Unpooled.wrappedBuffer(buffer.array());
    }
}
