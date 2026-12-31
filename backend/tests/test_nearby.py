import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np
import pandas as pd

import plain_words
import retrieval


class PlainWords(unittest.TestCase):
    def test_everyday_words_become_legal_ones(self):
        for text, legal in (
            ("I was dismissed after 12 years without notice", "termination of service"),
            ("My landlord has kept my deposit", "security deposit"),
            ("My cheque bounced", "dishonour of cheque"),
            ("My ex-wife won't let me see my daughter", "custody of minor child"),
        ):
            self.assertIn(legal, plain_words.gist(text)[1], text)

    def test_other_meanings_are_left_alone(self):
        for text in (
            "The court dismissed my appeal",
            "My petition was dismissed last week",
            "He had a cardiac arrest at home",
            "I met a friend from my college days",
            "I love watching films",
        ):
            self.assertEqual(plain_words.gist(text)[1], "", text)

    def test_a_long_story_is_searched_on_its_main_topic(self):
        story = (
            "I have a home loan. My landlord wants the shop back. We always paid the rent on time. "
            "Now he says we must vacate in a month and I do not know what to do about any of it. " * 2
        )
        said, topics = plain_words.gist(story)
        self.assertEqual(said, "")
        self.assertIn("landlord tenant eviction", topics)
        self.assertNotIn("borrower", topics)

    def test_filler_is_not_searched(self):
        self.assertEqual(plain_words.telling_words("I was going to the, and then he came with my"), "")


class Nearby(unittest.TestCase):
    def look(self, text, scores, per_case=3):
        cases = [f"case-{i}" for i in range(len(scores or [0])) for _ in range(per_case)]
        meta = pd.DataFrame({"citation": cases, "chunk_text": ["A\nB\nC\nD\nThe   text"] * len(cases)})
        index = type("Index", (), {"ntotal": len(cases), "search": lambda _, q, n: (None, np.arange(n).reshape(1, -1))})()
        self.asked = []

        def rate(query, passages):
            self.asked.append((query, passages))
            return scores and scores[: len(passages)]

        with (
            patch("retrieval._load_index", return_value=(index, meta)),
            patch("retrieval.embed_query", return_value=np.zeros(4, "float32")),
            patch("retrieval.lexical.search", return_value=[(i, 1.0) for i in range(len(cases))]),
            patch("retrieval.rerank.score_pairs", side_effect=rate),
        ):
            return retrieval.nearby(text, 6)

    def test_weak_matches_are_not_shown(self):
        self.assertEqual(self.look("My landlord kept my deposit", [-3.0, 2.0, -4.5]), ["case-1", "case-0"])

    def test_a_topic_it_does_not_know_needs_a_stronger_match(self):
        self.assertEqual(self.look("Cricket world cup final", [0.5, 1.5]), ["case-1"])

    def test_a_passing_mention_is_not_enough(self):
        self.assertEqual(self.look("My landlord kept my deposit", [5.0, 5.0], per_case=2), [])
        self.assertEqual(self.asked, [])

    def test_half_typed_filler_searches_nothing(self):
        for text in ("I was going to the", "What happened to me was that", "मेरे साथ यह हुआ"):
            self.assertEqual(self.look(text, [9.0]), [], text)
            self.assertEqual(self.asked, [])

    def test_margin_letters_are_dropped_before_scoring(self):
        self.look("My landlord kept my deposit", [1.0])
        self.assertEqual(self.asked[0][1], ["The text"])

    def test_no_scores_means_it_cannot_rank(self):
        self.assertIsNone(self.look("My landlord kept my deposit", None))


if __name__ == "__main__":
    unittest.main()
