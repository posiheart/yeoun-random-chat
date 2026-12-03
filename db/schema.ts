import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const sessions = sqliteTable('chat_sessions', {
  id: text('id').primaryKey(), tokenHash: text('token_hash').notNull().unique(), nickname: text('nickname').notNull(),
  state: text('state').notNull().default('idle'), roomId: text('room_id'), lastPeer: text('last_peer'),
  heartbeat: integer('heartbeat').notNull(), createdAt: integer('created_at').notNull(), typingAt: integer('typing_at').notNull().default(0), lastSent: integer('last_sent').notNull().default(0),
}, t => [index('idx_sessions_queue').on(t.state,t.heartbeat), index('idx_sessions_room').on(t.roomId)]);
export const messages = sqliteTable('chat_messages', {
  id: text('id').primaryKey(), roomId: text('room_id').notNull(), sender: text('sender').notNull(), body: text('body').notNull(), createdAt: integer('created_at').notNull(),
}, t => [index('idx_messages_room').on(t.roomId,t.createdAt)]);
