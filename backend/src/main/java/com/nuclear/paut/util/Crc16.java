package com.nuclear.paut.util;

public class Crc16 {

    private static final int POLYNOMIAL = 0x1021;
    private static final int INIT_VALUE = 0xFFFF;

    public static int compute(byte[] data, int offset, int length) {
        int crc = INIT_VALUE;
        for (int i = offset; i < offset + length; i++) {
            crc ^= (data[i] & 0xFF) << 8;
            for (int j = 0; j < 8; j++) {
                if ((crc & 0x8000) != 0) {
                    crc = (crc << 1) ^ POLYNOMIAL;
                } else {
                    crc = crc << 1;
                }
                crc &= 0xFFFF;
            }
        }
        return crc;
    }
}
