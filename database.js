require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
};

const DB_NAME = process.env.DB_NAME || 'vividplayer_db';

async function createDatabaseIfNotExists() {
  const connection = await mysql.createConnection(DB_CONFIG);
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.changeUser({ database: DB_NAME });
  return connection;
}

async function initializeSchema(connection) {
  const schemas = [
    // Sessions table - tracks user sessions
    `CREATE TABLE IF NOT EXISTS sessions (
      id VARCHAR(36) PRIMARY KEY,
      ip_address VARCHAR(45),
      user_agent TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      total_page_views INT DEFAULT 0,
      total_video_plays INT DEFAULT 0,
      total_notes_created INT DEFAULT 0,
      total_snapshots_taken INT DEFAULT 0,
      total_annotations_added INT DEFAULT 0
    ) ENGINE=InnoDB`,

    // Videos table - stores video metadata
    `CREATE TABLE IF NOT EXISTS videos (
      id VARCHAR(36) PRIMARY KEY,
      session_id VARCHAR(36),
      name VARCHAR(500) NOT NULL,
      url TEXT,
      is_demo TINYINT(1) DEFAULT 0,
      file_size BIGINT DEFAULT 0,
      duration_seconds FLOAT DEFAULT 0,
      file_type VARCHAR(50),
      thumbnail_url TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,

    // Video views tracking - each play session
    `CREATE TABLE IF NOT EXISTS video_views (
      id INT AUTO_INCREMENT PRIMARY KEY,
      video_id VARCHAR(36),
      session_id VARCHAR(36),
      started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      ended_at TIMESTAMP NULL,
      duration_watched FLOAT DEFAULT 0,
      total_duration FLOAT DEFAULT 0,
      watch_percentage FLOAT DEFAULT 0,
      paused_count INT DEFAULT 0,
      seeked_count INT DEFAULT 0,
      speed_changes INT DEFAULT 0,
      max_volume_level FLOAT DEFAULT 1.0,
      fullscreen_used TINYINT(1) DEFAULT 0,
      pip_used TINYINT(1) DEFAULT 0,
      loop_used TINYINT(1) DEFAULT 0,
      average_playback_speed FLOAT DEFAULT 1.0,
      eof_reached TINYINT(1) DEFAULT 0
    ) ENGINE=InnoDB`,

    // Notes table - user-created notes per video
    `CREATE TABLE IF NOT EXISTS notes (
      id VARCHAR(36) PRIMARY KEY,
      video_id VARCHAR(36),
      session_id VARCHAR(36),
      title VARCHAR(500),
      content TEXT,
      timestamp_seconds FLOAT DEFAULT 0,
      color VARCHAR(20) DEFAULT '#3b82f6',
      is_pinned TINYINT(1) DEFAULT 0,
      view_count INT DEFAULT 0,
      last_viewed_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,

    // Annotations table - timestamped overlays
    `CREATE TABLE IF NOT EXISTS annotations (
      id VARCHAR(36) PRIMARY KEY,
      video_id VARCHAR(36),
      session_id VARCHAR(36),
      text TEXT NOT NULL,
      timestamp_seconds FLOAT NOT NULL,
      duration_seconds FLOAT DEFAULT 3.0,
      view_count INT DEFAULT 0,
      last_viewed_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,

    // Action logs - comprehensive event logging
    `CREATE TABLE IF NOT EXISTS action_logs (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      session_id VARCHAR(36),
      video_id VARCHAR(36),
      event_type VARCHAR(100) NOT NULL,
      event_category VARCHAR(50) NOT NULL,
      event_data JSON,
      ip_address VARCHAR(45),
      user_agent TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_event_type (event_type),
      INDEX idx_event_category (event_category),
      INDEX idx_created_at (created_at)
    ) ENGINE=InnoDB`,

    // Snapshots table - captured frames
    `CREATE TABLE IF NOT EXISTS snapshots (
      id VARCHAR(36) PRIMARY KEY,
      video_id VARCHAR(36),
      session_id VARCHAR(36),
      image_data LONGTEXT,
      timestamp_seconds FLOAT DEFAULT 0,
      video_filters TEXT,
      download_count INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,

    // Player settings - persisted per session
    `CREATE TABLE IF NOT EXISTS player_settings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      session_id VARCHAR(36) NOT NULL,
      video_id VARCHAR(36),
      brightness FLOAT DEFAULT 100,
      contrast FLOAT DEFAULT 100,
      saturation FLOAT DEFAULT 100,
      blur FLOAT DEFAULT 0,
      grayscale FLOAT DEFAULT 0,
      sepia FLOAT DEFAULT 0,
      aspect_ratio VARCHAR(20) DEFAULT '16-9',
      playback_speed FLOAT DEFAULT 1.0,
      volume FLOAT DEFAULT 1.0,
      eq_bass FLOAT DEFAULT 0,
      eq_mid FLOAT DEFAULT 0,
      eq_treble FLOAT DEFAULT 0,
      eq_preset VARCHAR(50) DEFAULT 'flat',
      loop_enabled TINYINT(1) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,

    // Analytics aggregate table
    `CREATE TABLE IF NOT EXISTS analytics_summary (
      id INT AUTO_INCREMENT PRIMARY KEY,
      date DATE NOT NULL,
      total_sessions INT DEFAULT 0,
      total_video_plays INT DEFAULT 0,
      total_notes_created INT DEFAULT 0,
      total_annotations_added INT DEFAULT 0,
      total_snapshots_taken INT DEFAULT 0,
      total_watch_time_seconds FLOAT DEFAULT 0,
      unique_videos_played INT DEFAULT 0,
      most_played_video_id VARCHAR(36),
      average_watch_percentage FLOAT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_date (date)
    ) ENGINE=InnoDB`,

    // ==================== V3 NEW TABLES ====================

    // Users table - authentication
    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      username VARCHAR(100) NOT NULL UNIQUE,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      avatar_url TEXT,
      role ENUM('user','admin') DEFAULT 'user',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,

    // Bookmarks table - save video positions
    `CREATE TABLE IF NOT EXISTS bookmarks (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      session_id VARCHAR(36),
      video_id VARCHAR(36),
      video_name VARCHAR(500),
      video_url TEXT,
      position_seconds FLOAT DEFAULT 0,
      duration_seconds FLOAT DEFAULT 0,
      label VARCHAR(255) DEFAULT '',
      thumbnail_url TEXT,
      is_completed TINYINT(1) DEFAULT 0,
      last_watched_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,

    // Tags table
    `CREATE TABLE IF NOT EXISTS tags (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      name VARCHAR(100) NOT NULL,
      color VARCHAR(20) DEFAULT '#3b82f6',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY unique_tag_per_user (user_id, name)
    ) ENGINE=InnoDB`,

    // Video tags junction table
    `CREATE TABLE IF NOT EXISTS video_tags (
      video_id VARCHAR(36) NOT NULL,
      tag_id VARCHAR(36) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (video_id, tag_id),
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,

    // Saved Playlists table
    `CREATE TABLE IF NOT EXISTS playlists (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      session_id VARCHAR(36),
      name VARCHAR(255) NOT NULL,
      description TEXT,
      cover_url TEXT,
      is_public TINYINT(1) DEFAULT 0,
      share_token VARCHAR(64) UNIQUE,
      view_count INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`,

    // Playlist videos junction table
    `CREATE TABLE IF NOT EXISTS playlist_videos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      playlist_id VARCHAR(36) NOT NULL,
      video_id VARCHAR(36) NOT NULL,
      position INT DEFAULT 0,
      added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
      UNIQUE KEY unique_video_in_playlist (playlist_id, video_id)
    ) ENGINE=InnoDB`,

    // Share links table
    `CREATE TABLE IF NOT EXISTS share_links (
      id VARCHAR(36) PRIMARY KEY,
      video_id VARCHAR(36),
      playlist_id VARCHAR(36),
      video_name VARCHAR(500) DEFAULT '',
      video_url TEXT,
      token VARCHAR(64) NOT NULL UNIQUE,
      created_by VARCHAR(36),
      password_hash VARCHAR(255),
      max_views INT DEFAULT 0,
      view_count INT DEFAULT 0,
      expires_at TIMESTAMP NULL,
      is_active TINYINT(1) DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`,

    // YouTube downloads log
    `CREATE TABLE IF NOT EXISTS youtube_downloads (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      session_id VARCHAR(36),
      video_url TEXT NOT NULL,
      video_title VARCHAR(500),
      video_thumbnail TEXT,
      format VARCHAR(20) NOT NULL,
      quality VARCHAR(50),
      file_size BIGINT DEFAULT 0,
      status ENUM('pending','downloading','completed','failed') DEFAULT 'pending',
      file_path TEXT,
      error_message TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`
  ];

  for (const schema of schemas) {
    await connection.query(schema);
  }

  console.log('[DB] All tables initialized successfully');
}

async function initialize() {
  try {
    console.log('[DB] Connecting to MySQL...');
    const connection = await createDatabaseIfNotExists();
    console.log(`[DB] Connected to MySQL and using database: ${DB_NAME}`);
    await initializeSchema(connection);
    await connection.end();
    console.log('[DB] Schema initialization complete');
    return true;
  } catch (error) {
    console.error('[DB] Initialization failed:', error.message);
    console.error('[DB] Make sure MySQL is running and credentials in .env are correct');
    return false;
  }
}

// Run directly for setup
if (require.main === module) {
  initialize().then(success => {
    process.exit(success ? 0 : 1);
  });
}

module.exports = { initialize, DB_CONFIG, DB_NAME };
