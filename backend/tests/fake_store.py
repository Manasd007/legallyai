import copy
import itertools
import uuid
from types import SimpleNamespace


class Store:
    def __init__(self):
        self.rows = {}
        self.broken = set()
        self.after_write = set()
        self.clock = itertools.count(1)

    def table(self, name):
        return Query(self, name)


class Query:
    def __init__(self, store, name):
        self.store, self.name = store, name
        self.action, self.values, self.tests, self.among = "select", None, [], []

    def _act(self, action, values):
        self.action, self.values = action, copy.deepcopy(values)
        return self

    def insert(self, values):
        return self._act("insert", values)

    def delete(self):
        return self._act("delete", None)

    def upsert(self, values):
        return self._act("upsert", values)

    def update(self, values):
        return self._act("update", values)

    def select(self, *_):
        return self

    def order(self, *_, **__):
        return self

    limit = order

    def eq(self, key, value):
        self.tests.append((key, value))
        return self

    def in_(self, key, values):
        self.among.append((key, list(values)))
        return self

    def execute(self):
        broken = self.store.broken
        if "*" in broken or (self.name, self.action) in broken:
            raise ConnectionError("database is down")
        rows = self.store.rows.setdefault(self.name, {})
        found = [
            r
            for r in rows.values()
            if all(r.get(k) == v for k, v in self.tests) and all(r.get(k) in v for k, v in self.among)
        ]
        if self.action == "delete":
            for row in found:
                del rows[row["id"]]
        elif self.action == "update":
            for row in found:
                row.update(self.values)
        elif self.action != "select":
            values = self.values if isinstance(self.values, list) else [self.values]
            stamp = f"2026-01-01T00:00:{next(self.store.clock):06d}"
            found = []
            for value in values:
                key = value.get("id") or str(uuid.uuid4())
                rows[key] = {"created_at": stamp, "updated_at": stamp, **rows.get(key, {}), **value, "id": key}
                found.append(rows[key])
        if (self.name, self.action) in self.store.after_write:
            raise TimeoutError("the reply was lost")
        return SimpleNamespace(data=copy.deepcopy(found))
