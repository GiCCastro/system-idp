import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from fastapi import HTTPException

from app.routers.development.development import list_development_user


class DevelopmentAuthorizationTest(unittest.TestCase):
    def setUp(self):
        self.developments = [SimpleNamespace(id=1)]
        self.db = Mock()
        query = self.db.query.return_value
        query.filter.return_value.first.return_value = SimpleNamespace(
            id=10,
            manager_id=20,
            enterprise_id=1,
        )
        query.filter.return_value.all.return_value = self.developments

    def test_manager_can_view_own_development(self):
        result = list_development_user(
            user_id=10,
            db=self.db,
            user_logged={
                "user_id": 10,
                "role": "Gestor",
                "enterprise_id": 1,
            },
        )

        self.assertEqual(result, self.developments)

    def test_manager_can_view_direct_report_development(self):
        target_user = self.db.query.return_value.filter.return_value.first.return_value
        target_user.id = 20
        target_user.manager_id = 10

        result = list_development_user(
            user_id=20,
            db=self.db,
            user_logged={
                "user_id": 10,
                "role": "Gestor",
                "enterprise_id": 1,
            },
        )

        self.assertEqual(result, self.developments)

    def test_user_cannot_view_another_users_development(self):
        with self.assertRaises(HTTPException) as error:
            list_development_user(
                user_id=10,
                db=self.db,
                user_logged={
                    "user_id": 30,
                    "role": "Colaborador",
                    "enterprise_id": 1,
                },
            )

        self.assertEqual(error.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
