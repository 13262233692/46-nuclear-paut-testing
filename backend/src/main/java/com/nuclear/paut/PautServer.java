package com.nuclear.paut;

import com.nuclear.paut.handler.PautTcpHandler;
import com.nuclear.paut.handler.PautWebSocketHandler;
import com.nuclear.paut.protocol.PautFrameDecoder;
import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.ChannelInitializer;
import io.netty.channel.ChannelOption;
import io.netty.channel.EventLoopGroup;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.SocketChannel;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import io.netty.handler.codec.http.HttpObjectAggregator;
import io.netty.handler.codec.http.HttpServerCodec;
import io.netty.handler.codec.http.websocketx.WebSocketServerProtocolHandler;
import io.netty.handler.flush.FlushConsolidationHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class PautServer {

    private static final Logger logger = LoggerFactory.getLogger(PautServer.class);
    private static final int TCP_PORT = 9000;
    private static final int WS_PORT = 8080;
    private static final int WRITE_BUFFER_LOW_WATERMARK = 32 * 1024;
    private static final int WRITE_BUFFER_HIGH_WATERMARK = 256 * 1024;

    public static void main(String[] args) {
        EventLoopGroup tcpBossGroup = new NioEventLoopGroup(1);
        EventLoopGroup tcpWorkerGroup = new NioEventLoopGroup();
        EventLoopGroup wsBossGroup = new NioEventLoopGroup(1);
        EventLoopGroup wsWorkerGroup = new NioEventLoopGroup();

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            logger.info("Shutting down PAUT server...");
            tcpBossGroup.shutdownGracefully();
            tcpWorkerGroup.shutdownGracefully();
            wsBossGroup.shutdownGracefully();
            wsWorkerGroup.shutdownGracefully();
        }));

        try {
            ServerBootstrap tcpBootstrap = new ServerBootstrap();
            tcpBootstrap.group(tcpBossGroup, tcpWorkerGroup)
                    .channel(NioServerSocketChannel.class)
                    .option(ChannelOption.SO_BACKLOG, 128)
                    .childOption(ChannelOption.SO_KEEPALIVE, true)
                    .childHandler(new ChannelInitializer<SocketChannel>() {
                        @Override
                        protected void initChannel(SocketChannel ch) throws Exception {
                            ch.pipeline()
                                    .addLast(new PautFrameDecoder())
                                    .addLast(new PautTcpHandler());
                        }
                    });

            ServerBootstrap wsBootstrap = new ServerBootstrap();
            wsBootstrap.group(wsBossGroup, wsWorkerGroup)
                    .channel(NioServerSocketChannel.class)
                    .option(ChannelOption.SO_BACKLOG, 128)
                    .childOption(ChannelOption.SO_KEEPALIVE, true)
                    .childOption(ChannelOption.WRITE_BUFFER_WATER_MARK,
                            new io.netty.channel.WriteBufferWaterMark(WRITE_BUFFER_LOW_WATERMARK, WRITE_BUFFER_HIGH_WATERMARK))
                    .childHandler(new ChannelInitializer<SocketChannel>() {
                        @Override
                        protected void initChannel(SocketChannel ch) throws Exception {
                            ch.pipeline()
                                    .addLast(new FlushConsolidationHandler(256, true))
                                    .addLast(new HttpServerCodec())
                                    .addLast(new HttpObjectAggregator(65536))
                                    .addLast(new WebSocketServerProtocolHandler("/ws"))
                                    .addLast(new PautWebSocketHandler());
                        }
                    });

            tcpBootstrap.bind(TCP_PORT).sync();
            logger.info("PAUT TCP server started on port {}", TCP_PORT);

            wsBootstrap.bind(WS_PORT).sync();
            logger.info("PAUT WebSocket server started on port {}", WS_PORT);

            logger.info("PAUT Server is running. TCP:{} WS:{}", TCP_PORT, WS_PORT);

            Thread.currentThread().join();
        } catch (InterruptedException e) {
            logger.error("Server interrupted", e);
            Thread.currentThread().interrupt();
        } finally {
            tcpBossGroup.shutdownGracefully();
            tcpWorkerGroup.shutdownGracefully();
            wsBossGroup.shutdownGracefully();
            wsWorkerGroup.shutdownGracefully();
        }
    }
}
