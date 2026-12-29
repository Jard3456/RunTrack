-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(150) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RunnerProfile` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `birthDate` DATETIME(3) NULL,
    `weightKg` DECIMAL(5, 2) NULL,
    `heightCm` DECIMAL(5, 2) NULL,
    `level` ENUM('BEGINNER', 'INTERMEDIATE', 'ADVANCED') NOT NULL DEFAULT 'BEGINNER',
    `weeklyAvailableDays` INTEGER NOT NULL DEFAULT 3,
    `weeklyKm` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `RunnerProfile_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Activity` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `source` ENUM('GPS', 'MANUAL') NOT NULL,
    `title` VARCHAR(100) NULL,
    `distanceKm` DECIMAL(8, 3) NOT NULL,
    `durationSeconds` INTEGER NOT NULL,
    `averagePaceSecKm` INTEGER NULL,
    `averageSpeedKmh` DECIMAL(6, 2) NULL,
    `calories` INTEGER NULL,
    `elevationGainM` INTEGER NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `endedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `trainingSessionId` VARCHAR(30) NULL,

    UNIQUE INDEX `Activity_trainingSessionId_key`(`trainingSessionId`),
    INDEX `Activity_userId_startedAt_idx`(`userId`, `startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ActivityPoint` (
    `id` VARCHAR(30) NOT NULL,
    `activityId` VARCHAR(30) NOT NULL,
    `latitude` DECIMAL(10, 7) NOT NULL,
    `longitude` DECIMAL(10, 7) NOT NULL,
    `altitude` DECIMAL(8, 2) NULL,
    `recordedAt` DATETIME(3) NOT NULL,
    `sequence` INTEGER NOT NULL,

    INDEX `ActivityPoint_activityId_recordedAt_idx`(`activityId`, `recordedAt`),
    UNIQUE INDEX `ActivityPoint_activityId_sequence_key`(`activityId`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TrainingPlan` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `goal` ENUM('FIRST_5K', 'IMPROVE_5K', 'RUN_10K', 'HALF_MARATHON', 'MARATHON', 'IMPROVE_ENDURANCE', 'IMPROVE_SPEED') NOT NULL,
    `status` ENUM('ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `targetDistanceKm` DECIMAL(6, 2) NULL,
    `targetTimeSeconds` INTEGER NULL,
    `startDate` DATETIME(3) NOT NULL,
    `targetDate` DATETIME(3) NULL,
    `generatedByAI` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TrainingPlan_userId_status_idx`(`userId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TrainingSession` (
    `id` VARCHAR(30) NOT NULL,
    `trainingPlanId` VARCHAR(30) NOT NULL,
    `scheduledDate` DATETIME(3) NOT NULL,
    `workoutType` ENUM('EASY_RUN', 'LONG_RUN', 'INTERVALS', 'TEMPO', 'RECOVERY', 'REST', 'FARTLEK') NOT NULL,
    `status` ENUM('PENDING', 'COMPLETED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `title` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `targetDistanceKm` DECIMAL(6, 2) NULL,
    `targetDurationMin` INTEGER NULL,
    `targetPaceMin` INTEGER NULL,
    `targetPaceMax` INTEGER NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TrainingSession_trainingPlanId_scheduledDate_idx`(`trainingPlanId`, `scheduledDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PersonalRecord` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `distance` ENUM('FIVE_K', 'TEN_K', 'HALF_MARATHON', 'MARATHON') NOT NULL,
    `timeSeconds` INTEGER NOT NULL,
    `achievedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PersonalRecord_userId_distance_idx`(`userId`, `distance`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProgressStats` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `date` DATE NOT NULL,
    `totalDistanceKm` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `totalDurationSec` INTEGER NOT NULL DEFAULT 0,
    `totalActivities` INTEGER NOT NULL DEFAULT 0,
    `averagePaceSecKm` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ProgressStats_userId_date_key`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RunnerProfile` ADD CONSTRAINT `RunnerProfile_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Activity` ADD CONSTRAINT `Activity_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Activity` ADD CONSTRAINT `Activity_trainingSessionId_fkey` FOREIGN KEY (`trainingSessionId`) REFERENCES `TrainingSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ActivityPoint` ADD CONSTRAINT `ActivityPoint_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `Activity`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TrainingPlan` ADD CONSTRAINT `TrainingPlan_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TrainingSession` ADD CONSTRAINT `TrainingSession_trainingPlanId_fkey` FOREIGN KEY (`trainingPlanId`) REFERENCES `TrainingPlan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PersonalRecord` ADD CONSTRAINT `PersonalRecord_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProgressStats` ADD CONSTRAINT `ProgressStats_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
