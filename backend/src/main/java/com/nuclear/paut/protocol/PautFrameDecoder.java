package com.nuclear.paut.protocol;

import com.nuclear.paut.util.Crc16;
import io.netty.buffer.ByteBuf;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.ByteToMessageDecoder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;

public class PautFrameDecoder extends ByteToMessageDecoder {

    private static final Logger logger = LoggerFactory.getLogger(PautFrameDecoder.class);

    private static final int HEADER_SIZE = 4 + 1 + 4 + 4 + 4 + 2 + 4;
    private static final int FOOTER_SIZE = 2;

    @Override
    protected void decode(ChannelHandlerContext ctx, ByteBuf in, List<Object> out) throws Exception {
        if (in.readableBytes() < HEADER_SIZE) {
            return;
        }

        in.markReaderIndex();
        int frameStartIdx = in.readerIndex();

        int magic = in.readInt();
        if (magic != PautMessage.MAGIC) {
            logger.warn("Invalid magic header: 0x{} expected 0x{}",
                    Integer.toHexString(magic), Integer.toHexString(PautMessage.MAGIC));
            in.resetReaderIndex();
            in.skipBytes(1);
            return;
        }

        byte msgType = in.readByte();
        long seqNum = in.readUnsignedInt();
        float encoderX = in.readFloat();
        float encoderY = in.readFloat();
        int sampleCount = in.readUnsignedShort();
        long sampleRate = in.readUnsignedInt();

        int payloadSize = sampleCount * 2;

        if (in.readableBytes() < payloadSize + FOOTER_SIZE) {
            in.resetReaderIndex();
            return;
        }

        short[] amplitudes = new short[sampleCount];
        for (int i = 0; i < sampleCount; i++) {
            amplitudes[i] = in.readShort();
        }

        int receivedCrc = in.readUnsignedShort();

        int frameBodySize = HEADER_SIZE + payloadSize;
        byte[] crcData = new byte[frameBodySize];
        in.getBytes(frameStartIdx, crcData);
        int computedCrc = Crc16.compute(crcData, 0, crcData.length);

        if (receivedCrc != computedCrc) {
            logger.warn("CRC mismatch: received=0x{} computed=0x{} seq={} - FRAME DISCARDED",
                    Integer.toHexString(receivedCrc), Integer.toHexString(computedCrc), seqNum);
            return;
        }

        PautMessage msg = new PautMessage();
        msg.setMagic(magic);
        msg.setMsgType(msgType);
        msg.setSequenceNumber(seqNum);
        msg.setEncoderX(encoderX);
        msg.setEncoderY(encoderY);
        msg.setSampleCount(sampleCount);
        msg.setSampleRate(sampleRate);
        msg.setAmplitudes(amplitudes);
        msg.setCrc16(receivedCrc);

        int peak = 0;
        int peakIdx = 0;
        for (int i = 0; i < amplitudes.length; i++) {
            int unsignedAmp = Short.toUnsignedInt(amplitudes[i]);
            if (unsignedAmp > peak) {
                peak = unsignedAmp;
                peakIdx = i;
            }
        }
        msg.setPeakAmplitude((short) peak);
        msg.setPeakIndex(peakIdx);

        out.add(msg);
    }
}
