"""Create or reset a user from the command line.

    python -m scripts.create_user alice dispatcher          # prompts for the password
    EMO_NEW_PASSWORD='Str0ng-pass-123' python -m scripts.create_user cam-j6 sensor
"""
import getpass
import os
import sys

from sqlalchemy import select

from app import security
from app.db import User, session


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in security.ROLES:
        sys.exit(f"usage: create_user.py USERNAME ROLE   (ROLE: {', '.join(security.ROLES)})")
    name, role = sys.argv[1:]
    pw = os.environ.get("EMO_NEW_PASSWORD") or getpass.getpass("password: ")
    security.check_password_policy(pw)
    s = session()
    u = s.scalar(select(User).where(User.username == name))
    if u:
        u.password_hash, u.role, u.active = security.hash_password(pw), role, True
    else:
        s.add(User(username=name, password_hash=security.hash_password(pw), role=role))
    s.commit()
    print(f"{'updated' if u else 'created'} {name} ({role})")


if __name__ == "__main__":
    main()
