import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

interface ClientInfo {
  userId: number;
  role: string;
}

@WebSocketGateway({
  namespace: 'events',
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') || '*',
    credentials: true,
  },
})
export class EventsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private connectedClients = new Map<string, ClientInfo>();

  constructor(private readonly jwtService: JwtService) {}

  /**
   * 클라이언트 연결 처리
   */
  async handleConnection(client: Socket) {
    try {
      // JWT 토큰 검증
      const token = client.handshake.auth.token;

      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token`);
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);

      this.connectedClients.set(client.id, {
        userId: payload.sub,
        role: payload.role,
      });

      this.logger.log(`Client connected: ${client.id} (User: ${payload.sub})`);
    } catch (error) {
      this.logger.error('WebSocket authentication failed', error);
      client.disconnect();
    }
  }

  /**
   * 클라이언트 연결 해제 처리
   */
  handleDisconnect(client: Socket) {
    this.connectedClients.delete(client.id);
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  /**
   * 이벤트 브로드캐스트
   * @param eventName - 이벤트 이름
   * @param data - 전송할 데이터
   */
  broadcastEvent(eventName: string, data: any) {
    // 역할 기반 필터링
    this.connectedClients.forEach((client, socketId) => {
      if (client.role === 'ADMIN') {
        // ADMIN은 모든 이벤트 수신
        this.server.to(socketId).emit(eventName, data);
      } else if (client.role === 'FIELD') {
        // FIELD는 담당 지역 이벤트만 수신
        // TODO: UserRegion 체크 로직 추가
        this.server.to(socketId).emit(eventName, data);
      }
    });

    this.logger.debug(
      `Broadcast ${eventName} to ${this.connectedClients.size} clients`,
    );
  }

  /**
   * 특정 사용자에게만 이벤트 전송
   * @param userId - 사용자 ID
   * @param eventName - 이벤트 이름
   * @param data - 전송할 데이터
   */
  sendToUser(userId: number, eventName: string, data: any) {
    this.connectedClients.forEach((client, socketId) => {
      if (client.userId === userId) {
        this.server.to(socketId).emit(eventName, data);
      }
    });
  }

  /**
   * 클라이언트 → 서버: 이벤트 구독
   */
  @SubscribeMessage('subscribe:events')
  handleSubscribe(client: Socket, payload: { filters?: any }) {
    const clientInfo = this.connectedClients.get(client.id);
    this.logger.log(
      `Client ${client.id} (User: ${clientInfo?.userId}) subscribed to events`,
    );
    return { success: true };
  }

  /**
   * 클라이언트 → 서버: 이벤트 구독 해제
   */
  @SubscribeMessage('unsubscribe:events')
  handleUnsubscribe(client: Socket) {
    const clientInfo = this.connectedClients.get(client.id);
    this.logger.log(
      `Client ${client.id} (User: ${clientInfo?.userId}) unsubscribed from events`,
    );
    return { success: true };
  }
}
