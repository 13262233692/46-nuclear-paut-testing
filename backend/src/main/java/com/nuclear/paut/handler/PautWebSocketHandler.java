package com.nuclear.paut.handler;

import com.nuclear.paut.service.DataBridgeService;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.SimpleChannelInboundHandler;
import io.netty.handler.codec.http.websocketx.PingWebSocketFrame;
import io.netty.handler.codec.http.websocketx.PongWebSocketFrame;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.handler.codec.http.websocketx.WebSocketFrame;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class PautWebSocketHandler extends SimpleChannelInboundHandler<WebSocketFrame> {

    private static final Logger logger = LoggerFactory.getLogger(PautWebSocketHandler.class);
    private final DataBridgeService bridge = DataBridgeService.getInstance();

    @Override
    public void channelActive(ChannelHandlerContext ctx) throws Exception {
        logger.info("WebSocket channel active: {}", ctx.channel().id().asShortText());
        bridge.addChannel(ctx);
        super.channelActive(ctx);
    }

    @Override
    public void channelInactive(ChannelHandlerContext ctx) throws Exception {
        logger.info("WebSocket channel inactive: {}", ctx.channel().id().asShortText());
        bridge.removeChannel(ctx);
        super.channelInactive(ctx);
    }

    @Override
    protected void channelRead0(ChannelHandlerContext ctx, WebSocketFrame frame) throws Exception {
        if (frame instanceof TextWebSocketFrame textFrame) {
            String text = textFrame.text();
            if ("ping".equalsIgnoreCase(text)) {
                ctx.writeAndFlush(new TextWebSocketFrame("pong"));
            }
        } else if (frame instanceof PingWebSocketFrame) {
            ctx.writeAndFlush(new PongWebSocketFrame(frame.content().retain()));
        }
    }

    @Override
    public void exceptionCaught(ChannelHandlerContext ctx, Throwable cause) throws Exception {
        logger.error("WebSocket handler exception for {}", ctx.channel().id().asShortText(), cause);
        bridge.removeChannel(ctx);
        ctx.close();
    }
}
