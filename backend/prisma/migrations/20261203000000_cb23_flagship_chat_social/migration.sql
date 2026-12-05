-- Chatterbox CB2.3: Flagship Chat Redesign & Social Power Pack (Additive & Idempotent)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "xp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "allowAnonQa" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "streakCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "lastStreakDate" VARCHAR(16) NOT NULL DEFAULT '';

ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "isViewOnce" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "viewedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(280) NOT NULL DEFAULT '',
    "actorName" VARCHAR(48) NOT NULL DEFAULT '',
    "linkTab" VARCHAR(24) NOT NULL DEFAULT 'profile',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

CREATE TABLE IF NOT EXISTS "StarredMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StarredMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StarredMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StarredMessage_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "StarredMessage_userId_messageId_key" ON "StarredMessage"("userId", "messageId");
CREATE INDEX IF NOT EXISTS "StarredMessage_userId_createdAt_idx" ON "StarredMessage"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "ScheduledMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "content" VARCHAR(2000) NOT NULL,
    "sendAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScheduledMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ScheduledMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScheduledMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ScheduledMessage_sentAt_sendAt_idx" ON "ScheduledMessage"("sentAt", "sendAt");
CREATE INDEX IF NOT EXISTS "ScheduledMessage_senderId_conversationId_idx" ON "ScheduledMessage"("senderId", "conversationId");

CREATE TABLE IF NOT EXISTS "AnonQuestion" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "question" VARCHAR(300) NOT NULL,
    "answer" VARCHAR(500) NOT NULL DEFAULT '',
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnonQuestion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AnonQuestion_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "AnonQuestion_recipientId_createdAt_idx" ON "AnonQuestion"("recipientId", "createdAt");


-- Chatterbox CB2.5 Extensions (Additive & Idempotent)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dndEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dndStart" VARCHAR(8) NOT NULL DEFAULT '23:00';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dndEnd" VARCHAR(8) NOT NULL DEFAULT '07:00';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "checkInStreak" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastCheckInDate" VARCHAR(16) NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "SavedPost" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedPost_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SavedPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SavedPost_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SavedPost_userId_postId_key" ON "SavedPost"("userId", "postId");
CREATE INDEX IF NOT EXISTS "SavedPost_userId_createdAt_idx" ON "SavedPost"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "QuickReply" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" VARCHAR(32) NOT NULL,
    "text" VARCHAR(400) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuickReply_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "QuickReply_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "QuickReply_userId_createdAt_idx" ON "QuickReply"("userId", "createdAt");


-- Chatterbox CB2.6 Extensions (Crystal Minimal Default + Pin + Carousel + Countdown)
ALTER TABLE "User" ALTER COLUMN "themeKey" SET DEFAULT 'crystal-glass';
UPDATE "User" SET "themeKey" = 'crystal-glass' WHERE "themeKey" = 'midnight-neon';

ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "pinnedMessageId" TEXT;
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "extraMediaIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "countdownTitle" VARCHAR(80) NOT NULL DEFAULT '';
ALTER TABLE "Community" ADD COLUMN IF NOT EXISTS "countdownTarget" TIMESTAMP(3);
