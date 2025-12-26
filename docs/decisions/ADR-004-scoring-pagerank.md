# ADR-004: PageRank jako algorytm scoringu

> **Status**: Zaakceptowany
> **Data**: 2024-12-24
> **Decydenci**: Zespół TrollHunter

## Kontekst

Potrzebujemy algorytmu, który:
- Przypisuje "troll score" użytkownikom
- Uwzględnia powiązania z już oznaczonymi trollami
- Propaguje "trollowość" przez sieć interakcji
- Jest skalowalny do dziesiątek tysięcy użytkowników

## Rozważane opcje

### Opcja 1: Prosty scoring (liczba interakcji)
```
score = (retweets_of_trolls * 3 + replies_to_trolls * 2 + likes_of_trolls) / total_interactions
```
- **Zalety**: Prosty, szybki, łatwy do zrozumienia
- **Wady**: Nie uwzględnia sieci powiązań, łatwy do ominięcia

### Opcja 2: PageRank
- **Zalety**: Uwzględnia strukturę sieci, propagacja przez wiele hopów
- **Wady**: Bardziej skomplikowany, wymaga całego grafu w pamięci

### Opcja 3: Machine Learning (GNN)
- **Zalety**: Najlepsza dokładność teoretycznie
- **Wady**: Wymaga danych treningowych, overkill dla MVP

## Decyzja

**Wybieramy Personalized PageRank** jako główny algorytm scoringu.

## Uzasadnienie

1. **Propagacja "trollowości"** - jeśli A retweetuje B, B retweetuje C (trolla), to A dostaje pewien score
2. **Odporność na manipulation** - trudniej oszukać niż prosty counting
3. **Gotowa implementacja** - NetworkX i Neo4j GDS mają PageRank
4. **Sprawdzony** - Google używa od 1998, dojrzały algorytm

## Algorytm szczegółowo

### Personalized PageRank

Standardowy PageRank traktuje wszystkie węzły równo. My używamy **Personalized PageRank**, gdzie "seed nodes" (potwierdzone trolle) mają initial score = 1.0.

```
PR(u) = (1-d) + d * Σ (PR(v) * w(v,u) / out_degree(v))
gdzie:
- d = damping factor (0.85)
- w(v,u) = waga krawędzi v→u
- out_degree(v) = liczba wychodzących krawędzi z v
```

### Wagi krawędzi

Różne typy interakcji mają różne wagi:

| Typ interakcji | Waga | Uzasadnienie |
|----------------|------|--------------|
| RETWEET | 1.0 | Pełne poparcie, propagacja treści |
| QUOTE | 0.7 | Może być krytyczny, ale propaguje |
| REPLY (pozytywny) | 0.5 | Interakcja, ale nie zawsze poparcie |
| LIKE | 0.2 | Słaby sygnał |
| FOLLOW | 0.3 | Chęć śledzenia, ale pasywna |

### Time decay

Stare interakcje mają mniejszą wagę:

```python
decay_factor = exp(-lambda * days_since_interaction)
# lambda = 0.01 → po 100 dniach waga spada do ~37%
effective_weight = base_weight * decay_factor
```

## Implementacja

### W NetworkX (Python)

```python
import networkx as nx

def calculate_troll_scores(graph: nx.DiGraph, seed_trolls: list[str]) -> dict[str, float]:
    """
    Oblicza troll scores używając Personalized PageRank.

    Args:
        graph: Graf interakcji (User -> User przez RETWEET/REPLY/etc)
        seed_trolls: Lista ID potwierdzonych trolli

    Returns:
        Dict mapping user_id -> troll_score (0.0 - 1.0)
    """
    # Personalization vector - seed trolls mają wagę 1
    personalization = {node: 0.0 for node in graph.nodes()}
    for troll in seed_trolls:
        if troll in personalization:
            personalization[troll] = 1.0

    # Normalizacja
    total = sum(personalization.values())
    if total > 0:
        personalization = {k: v/total for k, v in personalization.items()}

    # PageRank z personalizacją
    scores = nx.pagerank(
        graph,
        alpha=0.85,  # damping factor
        personalization=personalization,
        weight='weight'  # używa atrybutu 'weight' na krawędziach
    )

    return scores
```

### W Neo4j GDS (alternatywa)

```cypher
CALL gds.pageRank.stream('trollGraph', {
    maxIterations: 20,
    dampingFactor: 0.85,
    sourceNodes: $seedTrolls
})
YIELD nodeId, score
RETURN gds.util.asNode(nodeId).username AS user, score
ORDER BY score DESC
```

## Konsekwencje

### Pozytywne
- Uwzględnia strukturę sieci (nie tylko bezpośrednie interakcje)
- Odporny na proste manipulacje
- Skalowalny (O(n) pamięć, O(n*k) czas gdzie k=iteracje)
- Łatwy do wyjaśnienia użytkownikowi ("score bazowany na powiązaniach z trollami")

### Negatywne
- Wymaga całego grafu w pamięci dla NetworkX
- Wymaga przeliczania przy zmianach (batch, nie real-time)
- Może dawać false positives dla osób krytykujących trolli

### Ryzyka i Mitygacje

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
|--------|-------------------|-------|-----------|
| False positives | Średnie | Wysoki | Minimum threshold, confidence interval, whitelist |
| Wydajność przy dużym grafie | Średnie | Średni | Batch processing, Neo4j GDS, incremental updates |
| Manipulation przez fake accounts | Niskie | Średni | Account age factor, minimum activity |

## Konfiguracja

```python
SCORING_CONFIG = {
    'damping_factor': 0.85,
    'max_iterations': 100,
    'convergence_threshold': 1e-6,
    'weights': {
        'RETWEET': 1.0,
        'QUOTE': 0.7,
        'REPLY': 0.5,
        'LIKE': 0.2,
        'FOLLOW': 0.3,
    },
    'time_decay_lambda': 0.01,  # ~37% po 100 dniach
    'min_interactions_threshold': 3,  # min interakcje by mieć score
}
```

## Batch processing

PageRank będzie uruchamiany:
- **Przy starcie** backendu (full recalculation)
- **Co godzinę** (scheduled job)
- **On-demand** przez API endpoint (dla admina)

Nie real-time, bo:
1. Zbyt kosztowne obliczeniowo
2. Wyniki stabilne (nie zmieniają się co sekundę)
3. Cache w extension wystarcza

## Alternatywy odrzucone

- **HITS (Hyperlink-Induced Topic Search)** - bardziej skomplikowany, mniej intuicyjny
- **Katz Centrality** - podobny do PageRank, ale gorzej skaluje
- **Random Walk with Restart** - equivalent to PageRank, ale wolniejszy
- **Label Propagation** - zbyt prosty, brak wag

## Referencje

- [PageRank original paper](http://ilpubs.stanford.edu:8090/422/)
- [Personalized PageRank](https://cs.stanford.edu/people/jure/pubs/topic-www07.pdf)
- [NetworkX PageRank](https://networkx.org/documentation/stable/reference/algorithms/generated/networkx.algorithms.link_analysis.pagerank_alg.pagerank.html)
- [Neo4j GDS PageRank](https://neo4j.com/docs/graph-data-science/current/algorithms/page-rank/)
