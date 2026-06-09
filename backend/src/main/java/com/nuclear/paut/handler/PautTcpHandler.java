package com.nuclear.paut.handler;

import com.nuclear.paut.protocol.PautMessage;
import com.nuclear.paut.service.DataBridgeService;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.SimpleChannelInboundHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class PautTcpHandler extends SimpleChannelInboundHandler<PautMessage> {

    private static final Logger logger = LoggerFactory.getLogger(PautTcpHandler.class);
    private final DataBridgeService bridge = DataBridgeService.getInstance();

    @Override
    protected void channelRead0(ChannelHandlerContext ctx, PautMessage msg) throws Exception {
        bridge.broadcastAscan(msg);
    }

    @Override
    public void channelActive(ChannelHandlerContext ctx) throws Exception {
        logger.info("PAUT device connected: {}", ctx.channel().remoteAddress());
        super.channelActive(ctx);
    }

    @Override
    public void channelInactive(ChannelHandlerContext ctx) throws Exception {
        logger.info("PAUT device disconnected: {}", ctx.channel().remoteAddress());
        super.channelInactive(ctx);
    }

    @Override
    public void exceptionCaught(ChannelHandlerContext ctx, Throwable cause) throws Exception {
        logger.error("TCP handler exception for {}", ctx.channel().remoteAddress(), cause);
        ctx.close();
    }
}
