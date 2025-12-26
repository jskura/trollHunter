# ADR-001: Wybór Neo4j jako bazy danych

> **Status**: Zaakceptowany
> **Data**: 2024-12-24
> **Decydenci**: Zespół TrollHunter

## Kontekst

Projekt TrollHunter wymaga przechowywania i analizowania powiązań między użytkownikami platformy X/Twitter. Kluczowe operacje to:
- Śledzenie kto retweetuje/cytuje/odpowiada komu
- Analiza sieci powiązań (graf)
- Obliczanie propagacji "trollowości" przez sieć (PageRank)
- Szybkie zapytania o powiązania między użytkownikami

## Rozważane opcje

### Opcja 1: PostgreSQL (relacyjna)
- **Zalety**: Dojrzała, powszechnie znana, ACID, dobre tooling
- **Wady**: Słaba wydajność dla zapytań grafowych (wiele JOINów), trudna reprezentacja relacji N:M

### Opcja 2: MongoDB (dokumentowa)
- **Zalety**: Elastyczny schemat, dobra skalowalność
- **Wady**: Brak natywnego wsparcia dla grafów, trudne traverse relacji

### Opcja 3: Neo4j (grafowa)
- **Zalety**: Natywna reprezentacja grafów, szybkie traverse, wbudowane algorytmy grafowe (GDS)
- **Wady**: Mniej popularna, krzywa uczenia Cypher, większe zużycie pamięci

## Decyzja

**Wybieramy Neo4j Community Edition** uruchamianą lokalnie w Docker.

## Uzasadnienie

1. **Naturalny model danych** - relacje społeczne są grafem; User-RETWEETS->Tweet-POSTED_BY->User to naturalny pattern
2. **PageRank out-of-box** - Neo4j GDS (Graph Data Science) ma gotową implementację PageRank
3. **Wydajność traverse** - zapytanie "znajdź wszystkich, którzy retweetowali trolli w 2 krokach" jest O(n) w grafie vs O(n²) w SQL
4. **Local-first** - Neo4j Community jest darmowe i działa na localhost
5. **Cypher** - czytelny język zapytań dla grafów

## Konsekwencje

### Pozytywne
- Szybkie zapytania o powiązania
- Łatwa implementacja PageRank
- Wizualizacja w Neo4j Browser podczas developmentu
- Elastyczny schemat (łatwe dodawanie nowych typów relacji)

### Negatywne
- Zespół musi nauczyć się Cypher
- Większe zużycie RAM niż PostgreSQL
- Mniej zasobów/tutoriali w internecie
- Brak transakcji rozproszonych (nieistotne dla local-first)

### Ryzyka i Mitygacje

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
|--------|-------------------|-------|-----------|
| Wydajność przy 100k+ węzłów | Średnie | Średni | Indeksy, batch processing, cache |
| Krzywa uczenia Cypher | Niskie | Niski | Dokumentacja, przykłady w repo |
| Cold start kontenera Docker | Niskie | Niski | Health check, graceful degradation |

## Alternatywy odrzucone

- **ArangoDB** - multi-model, ale mniej dojrzały ekosystem grafowy
- **Amazon Neptune** - wymaga chmury, sprzeczne z local-first
- **TigerGraph** - enterprise-focused, overkill dla tego projektu

## Referencje

- [Neo4j Documentation](https://neo4j.com/docs/)
- [Neo4j GDS PageRank](https://neo4j.com/docs/graph-data-science/current/algorithms/page-rank/)
- [Cypher Query Language](https://neo4j.com/developer/cypher/)
