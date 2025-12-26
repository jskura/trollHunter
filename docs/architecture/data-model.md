# TrollHunter - Data Model (Neo4j)

> **Wersja**: 1.0
> **Data**: 2024-12-24
> **Status**: Draft

## 1. Graph Overview

```
                    ┌─────────────┐
                    │  TrollList  │
                    │  (source)   │
                    └──────▲──────┘
                           │
                    IMPORTED_FROM
                           │
┌─────────────┐    ┌──────┴──────┐    ┌─────────────┐
│    Tweet    │◀───│    User     │───▶│Classification│
│             │    │             │    │             │
└─────────────┘    └─────────────┘    └─────────────┘
       ▲                  │
       │            INTERACTS_WITH
       │                  │
  POSTED/RT/             ▼
  REPLY/QUOTE     ┌─────────────┐
       │          │    User     │
       └──────────│   (other)   │
                  └─────────────┘
```

## 2. Node Schemas

### 2.1 User

Reprezentuje użytkownika X/Twitter.

```cypher
CREATE (u:User {
    // === Identyfikatory ===
    twitter_id: "1234567890",           // Unikalny ID z X (string)
    username: "example_user",           // @handle (bez @)

    // === Profil ===
    display_name: "Example User",       // Nazwa wyświetlana
    bio: "User biography text...",      // Bio (max 160 chars)
    profile_image_url: "https://...",   // URL avatara
    followers_count: 1234,              // Liczba followerów
    following_count: 567,               // Liczba followowanych
    tweets_count: 890,                  // Liczba tweetów
    account_created_at: datetime(),     // Data utworzenia konta X
    location: "Warsaw, Poland",         // Lokalizacja (jeśli podana)
    verified: false,                    // Czy zweryfikowany
    protected: false,                   // Czy konto prywatne

    // === Scoring ===
    troll_score: 0.75,                  // 0.0 - 1.0 (PageRank result)
    troll_score_updated_at: datetime(), // Kiedy ostatnio przeliczono
    troll_score_version: 1,             // Wersja algorytmu

    // === Klasyfikacja ===
    classification_status: "suspected", // unknown | suspected | confirmed
    is_confirmed_troll: false,          // Shorthand dla status=confirmed
    classified_at: datetime(),          // Kiedy po raz pierwszy sklasyfikowano
    classified_by: "algorithm",         // manual | import | algorithm | botometer

    // === Whitelist ===
    is_whitelisted: false,              // Na whitelist?
    whitelisted_at: null,               // Kiedy dodano do whitelist
    whitelist_reason: null,             // Powód whitelist

    // === Metadata ===
    first_seen_at: datetime(),          // Kiedy pierwszy raz widzieliśmy
    last_seen_at: datetime(),           // Ostatnia aktywność
    last_updated_at: datetime(),        // Ostatnia aktualizacja danych

    // === Statistics (cache) ===
    interactions_with_trolls: 15,       // Liczba interakcji z trollami
    direct_troll_connections: 5         // Bezpośrednie połączenia
})
```

**Indeksy**:
```cypher
CREATE CONSTRAINT user_twitter_id_unique FOR (u:User) REQUIRE u.twitter_id IS UNIQUE;
CREATE INDEX user_username FOR (u:User) ON (u.username);
CREATE INDEX user_troll_score FOR (u:User) ON (u.troll_score);
CREATE INDEX user_classification_status FOR (u:User) ON (u.classification_status);
```

### 2.2 Tweet

Reprezentuje pojedynczy tweet.

```cypher
CREATE (t:Tweet {
    // === Identyfikatory ===
    tweet_id: "1234567890123456789",    // Unikalny ID tweeta

    // === Content ===
    content: "Tweet text content...",   // Treść (max 280 chars)
    content_hash: "sha256...",          // Hash treści (dla dedup)
    language: "pl",                     // Język (ISO 639-1)

    // === Metadata ===
    created_at: datetime(),             // Kiedy opublikowany

    // === Engagement (snapshot) ===
    likes_count: 89,                    // Liczba like'ów
    retweets_count: 45,                 // Liczba RT
    replies_count: 12,                  // Liczba odpowiedzi
    quotes_count: 5,                    // Liczba quote tweets

    // === Type ===
    is_retweet: false,                  // Czy to RT
    is_reply: false,                    // Czy to odpowiedź
    is_quote: false,                    // Czy to quote
    original_tweet_id: null,            // ID oryginalnego tweeta (jeśli RT/reply/quote)

    // === Flagging ===
    is_flagged: true,                   // Czy oznaczony jako podejrzany
    flagged_at: datetime(),             // Kiedy oznaczony
    flag_reason: "Disinformation",      // Powód oznaczenia

    // === Metadata ===
    first_seen_at: datetime(),          // Kiedy pierwszy raz widzieliśmy
    source_url: "https://x.com/..."     // URL tweeta
})
```

**Indeksy**:
```cypher
CREATE CONSTRAINT tweet_id_unique FOR (t:Tweet) REQUIRE t.tweet_id IS UNIQUE;
CREATE INDEX tweet_created_at FOR (t:Tweet) ON (t.created_at);
CREATE INDEX tweet_is_flagged FOR (t:Tweet) ON (t.is_flagged);
```

### 2.3 TrollList

Reprezentuje źródło importu (zewnętrzna lista trolli).

```cypher
CREATE (tl:TrollList {
    // === Identyfikatory ===
    id: "uuid-v4",                       // Wewnętrzny ID

    // === Source info ===
    source_type: "twitter_list",         // twitter_list | botometer | csv | manual_batch
    source_name: "Russian Trolls",       // Nazwa źródła
    source_url: "https://twitter.com/i/lists/123456",  // URL źródła
    source_author: "@researcher",        // Autor listy (jeśli znany)

    // === Import info ===
    imported_at: datetime(),             // Kiedy zaimportowano
    imported_by: "local_user",           // Kto importował
    user_count: 152,                     // Liczba użytkowników w imporcie

    // === Credibility ===
    credibility_score: 0.8,              // 0.0 - 1.0
    credibility_reason: "Verified researcher", // Uzasadnienie

    // === Description ===
    description: "Curated list of known Russian troll accounts",

    // === Status ===
    is_active: true,                     // Czy aktywna
    deactivated_at: null,                // Kiedy dezaktywowana (soft delete)
    deactivated_reason: null             // Powód dezaktywacji
})
```

**Indeksy**:
```cypher
CREATE CONSTRAINT trolllist_id_unique FOR (tl:TrollList) REQUIRE tl.id IS UNIQUE;
CREATE INDEX trolllist_source_type FOR (tl:TrollList) ON (tl.source_type);
```

### 2.4 Classification

Reprezentuje pojedynczą klasyfikację użytkownika.

```cypher
CREATE (c:Classification {
    // === Identyfikatory ===
    id: "uuid-v4",                       // Wewnętrzny ID

    // === Classification info ===
    timestamp: datetime(),               // Kiedy sklasyfikowano
    source: "manual",                    // manual | import | algorithm | botometer

    // === Details ===
    reason: "Spreads Russian propaganda", // Powód (opcjonalny)
    evidence: ["url1", "url2"],          // Dowody (opcjonalne)

    // === Confidence ===
    confidence: 0.95,                    // 0.0 - 1.0

    // === Metadata ===
    classified_by_user: "local_user",    // Kto sklasyfikował (local)

    // === Status ===
    is_active: true,                     // Czy aktywna klasyfikacja
    superseded_by: null,                 // ID nowszej klasyfikacji
    superseded_at: null                  // Kiedy zastąpiona
})
```

**Indeksy**:
```cypher
CREATE CONSTRAINT classification_id_unique FOR (c:Classification) REQUIRE c.id IS UNIQUE;
CREATE INDEX classification_timestamp FOR (c:Classification) ON (c.timestamp);
CREATE INDEX classification_source FOR (c:Classification) ON (c.source);
```

## 3. Relationship Schemas

### 3.1 User → Tweet Relationships

```cypher
// User opublikował tweet
(u:User)-[:POSTED {
    at: datetime()
}]->(t:Tweet)

// User zretweetował tweet
(u:User)-[:RETWEETED {
    at: datetime(),
    seen_at: datetime()                  // Kiedy my to widzieliśmy
}]->(t:Tweet)

// User odpowiedział na tweet
(u:User)-[:REPLIED_TO {
    at: datetime(),
    reply_tweet_id: "...",               // ID odpowiedzi
    reply_content: "...",                // Treść odpowiedzi
    sentiment: "positive"                // positive | negative | neutral (future)
}]->(t:Tweet)

// User zacytował tweet
(u:User)-[:QUOTED {
    at: datetime(),
    quote_tweet_id: "...",               // ID quote tweeta
    quote_content: "..."                 // Treść cytatu
}]->(t:Tweet)

// User polubił tweet
(u:User)-[:LIKES {
    at: datetime()
}]->(t:Tweet)
```

### 3.2 User → User Relationships

```cypher
// User śledzi usera
(u1:User)-[:FOLLOWS {
    since: datetime(),
    seen_at: datetime()
}]->(u2:User)

// Agregacja interakcji (dla PageRank)
(u1:User)-[:INTERACTS_WITH {
    weight: 0.85,                        // Suma ważona interakcji
    interaction_count: 15,               // Liczba interakcji
    last_interaction: datetime(),        // Ostatnia interakcja

    // Breakdown
    retweet_count: 5,
    reply_count: 3,
    quote_count: 2,
    like_count: 5,

    // Computed
    effective_weight: 0.72               // Po time decay
}]->(u2:User)
```

### 3.3 Classification Relationships

```cypher
// User ma klasyfikację
(u:User)-[:CLASSIFIED_AS {
    at: datetime(),
    is_active: true                      // Czy to aktualna klasyfikacja
}]->(c:Classification)

// User importowany z listy
(u:User)-[:IMPORTED_FROM {
    imported_at: datetime(),
    original_data: {                     // Dane z momentu importu
        followers_count: 1234,
        botometer_cap: 0.87
    }
}]->(tl:TrollList)
```

## 4. Example Queries

### 4.1 Znajdź wszystkich trolli

```cypher
MATCH (u:User)
WHERE u.classification_status = 'confirmed'
   OR u.troll_score > 0.7
RETURN u.username, u.troll_score, u.classification_status
ORDER BY u.troll_score DESC
LIMIT 100
```

### 4.2 Znajdź interakcje usera z trollami

```cypher
MATCH (u:User {username: $username})-[r:INTERACTS_WITH]->(troll:User)
WHERE troll.is_confirmed_troll = true
RETURN troll.username, r.weight, r.interaction_count
ORDER BY r.weight DESC
```

### 4.3 Eksport grafu dla PageRank

```cypher
MATCH (a:User)-[r:INTERACTS_WITH]->(b:User)
WHERE b.is_confirmed_troll = true OR b.troll_score > 0.5
RETURN a.twitter_id AS source,
       b.twitter_id AS target,
       r.weight AS weight,
       r.last_interaction AS timestamp
```

### 4.4 Historia klasyfikacji usera

```cypher
MATCH (u:User {username: $username})-[r:CLASSIFIED_AS]->(c:Classification)
RETURN c.timestamp, c.source, c.reason, c.confidence, r.is_active
ORDER BY c.timestamp DESC
```

### 4.5 Statystyki importu

```cypher
MATCH (tl:TrollList)<-[:IMPORTED_FROM]-(u:User)
RETURN tl.source_name, tl.source_type, count(u) AS user_count
ORDER BY user_count DESC
```

## 5. Data Lifecycle

### 5.1 User Lifecycle

```
[Not Exists] ──create──▶ [Unknown] ──flag/import──▶ [Suspected]
                              │                          │
                              │                          │ manual confirm
                              │                          ▼
                              │                     [Confirmed]
                              │                          │
                              │                          │ whitelist
                              ▼                          ▼
                        [Whitelisted] ◀────────────[Whitelisted]
```

### 5.2 Score Updates

```
[New User]
    │
    │ Initial score from source
    ▼
[troll_score = source_credibility]
    │
    │ PageRank batch job
    ▼
[troll_score = pagerank_result]
    │
    │ Every hour
    ▼
[Updated score]
```

## 6. Constraints and Validation

### Business Rules

1. **Unique Identifiers**
   - `User.twitter_id` must be unique
   - `Tweet.tweet_id` must be unique
   - `Classification.id` must be unique

2. **Score Ranges**
   - `troll_score` must be 0.0 - 1.0
   - `credibility_score` must be 0.0 - 1.0
   - `confidence` must be 0.0 - 1.0

3. **Classification Rules**
   - Only one active Classification per User
   - Manual classification overrides import/algorithm
   - Whitelisted users excluded from algorithm scoring

4. **Relationship Rules**
   - `INTERACTS_WITH` is aggregated (one per pair)
   - `CLASSIFIED_AS` can have multiple (history)
   - `IMPORTED_FROM` can have multiple (multiple sources)
