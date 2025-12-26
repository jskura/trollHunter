// TrollHunter Neo4j Schema Initialization
// Run this script after starting Neo4j for the first time
// Execute in Neo4j Browser: http://localhost:7474

// =====================================================
// CONSTRAINTS (Unique identifiers)
// =====================================================

// User must have unique twitter_id
CREATE CONSTRAINT user_twitter_id_unique IF NOT EXISTS
FOR (u:User) REQUIRE u.twitter_id IS UNIQUE;

// Tweet must have unique tweet_id
CREATE CONSTRAINT tweet_id_unique IF NOT EXISTS
FOR (t:Tweet) REQUIRE t.tweet_id IS UNIQUE;

// TrollList must have unique id
CREATE CONSTRAINT trolllist_id_unique IF NOT EXISTS
FOR (tl:TrollList) REQUIRE tl.id IS UNIQUE;

// Classification must have unique id
CREATE CONSTRAINT classification_id_unique IF NOT EXISTS
FOR (c:Classification) REQUIRE c.id IS UNIQUE;

// =====================================================
// INDEXES (Performance optimization)
// =====================================================

// User indexes
CREATE INDEX user_username IF NOT EXISTS FOR (u:User) ON (u.username);
CREATE INDEX user_troll_score IF NOT EXISTS FOR (u:User) ON (u.troll_score);
CREATE INDEX user_classification_status IF NOT EXISTS FOR (u:User) ON (u.classification_status);
CREATE INDEX user_is_confirmed_troll IF NOT EXISTS FOR (u:User) ON (u.is_confirmed_troll);

// Tweet indexes
CREATE INDEX tweet_created_at IF NOT EXISTS FOR (t:Tweet) ON (t.created_at);
CREATE INDEX tweet_is_flagged IF NOT EXISTS FOR (t:Tweet) ON (t.is_flagged);

// Classification indexes
CREATE INDEX classification_timestamp IF NOT EXISTS FOR (c:Classification) ON (c.timestamp);
CREATE INDEX classification_source IF NOT EXISTS FOR (c:Classification) ON (c.source);

// TrollList indexes
CREATE INDEX trolllist_source_type IF NOT EXISTS FOR (tl:TrollList) ON (tl.source_type);

// =====================================================
// RELATIONSHIP INDEXES (Interaction tracking)
// =====================================================

// Specific interaction relationship indexes
CREATE INDEX rel_retweeted_at IF NOT EXISTS FOR ()-[r:RETWEETED]-() ON (r.at);
CREATE INDEX rel_replied_to_at IF NOT EXISTS FOR ()-[r:REPLIED_TO]-() ON (r.at);
CREATE INDEX rel_quoted_at IF NOT EXISTS FOR ()-[r:QUOTED]-() ON (r.at);
CREATE INDEX rel_likes_at IF NOT EXISTS FOR ()-[r:LIKES]-() ON (r.at);

// Aggregate INTERACTS_WITH relationship for PageRank
CREATE INDEX rel_interacts_with_weight IF NOT EXISTS FOR ()-[r:INTERACTS_WITH]-() ON (r.weight);
CREATE INDEX rel_interacts_with_count IF NOT EXISTS FOR ()-[r:INTERACTS_WITH]-() ON (r.interaction_count);

// =====================================================
// VERIFICATION
// =====================================================

// Show all constraints
SHOW CONSTRAINTS;

// Show all indexes
SHOW INDEXES;
