package com.nuclear.paut.protocol;

public class PautMessage {

    public static final int MAGIC = 0x50415554;
    public static final byte MSG_TYPE_ASCAN = 1;

    private int magic = MAGIC;
    private byte msgType = MSG_TYPE_ASCAN;
    private long sequenceNumber;
    private float encoderX;
    private float encoderY;
    private int sampleCount;
    private long sampleRate;
    private short[] amplitudes;
    private short peakAmplitude;
    private int peakIndex;
    private int crc16;

    public int getMagic() {
        return magic;
    }

    public void setMagic(int magic) {
        this.magic = magic;
    }

    public byte getMsgType() {
        return msgType;
    }

    public void setMsgType(byte msgType) {
        this.msgType = msgType;
    }

    public long getSequenceNumber() {
        return sequenceNumber;
    }

    public void setSequenceNumber(long sequenceNumber) {
        this.sequenceNumber = sequenceNumber;
    }

    public float getEncoderX() {
        return encoderX;
    }

    public void setEncoderX(float encoderX) {
        this.encoderX = encoderX;
    }

    public float getEncoderY() {
        return encoderY;
    }

    public void setEncoderY(float encoderY) {
        this.encoderY = encoderY;
    }

    public int getSampleCount() {
        return sampleCount;
    }

    public void setSampleCount(int sampleCount) {
        this.sampleCount = sampleCount;
    }

    public long getSampleRate() {
        return sampleRate;
    }

    public void setSampleRate(long sampleRate) {
        this.sampleRate = sampleRate;
    }

    public short[] getAmplitudes() {
        return amplitudes;
    }

    public void setAmplitudes(short[] amplitudes) {
        this.amplitudes = amplitudes;
    }

    public short getPeakAmplitude() {
        return peakAmplitude;
    }

    public void setPeakAmplitude(short peakAmplitude) {
        this.peakAmplitude = peakAmplitude;
    }

    public int getPeakIndex() {
        return peakIndex;
    }

    public void setPeakIndex(int peakIndex) {
        this.peakIndex = peakIndex;
    }

    public int getCrc16() {
        return crc16;
    }

    public void setCrc16(int crc16) {
        this.crc16 = crc16;
    }

    @Override
    public String toString() {
        return "PautMessage{" +
                "magic=0x" + Integer.toHexString(magic) +
                ", msgType=" + msgType +
                ", sequenceNumber=" + sequenceNumber +
                ", encoderX=" + encoderX +
                ", encoderY=" + encoderY +
                ", sampleCount=" + sampleCount +
                ", sampleRate=" + sampleRate +
                ", peakAmplitude=" + peakAmplitude +
                ", peakIndex=" + peakIndex +
                ", crc16=0x" + Integer.toHexString(crc16) +
                '}';
    }
}
