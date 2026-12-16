"""Create demo accounts for a presentation: one per role, with generated passwords printed once.

    python -m scripts.demo_setup                       # random passwords
    python -m scripts.demo_setup --password 'Demo-Pass-123'    # same password for all four
    python -m scripts.demo_setup --reset               # re-create existing demo accounts with new passwords
"""
import argparse
import secrets

from sqlalchemy import select

from app import security
from app.db import User, session

DEMO = [("demo-dispatcher", "dispatcher"), ("demo-operator", "operator"), ("demo-viewer", "viewer"), ("cam-sensor", "sensor")]


def main(argv=None) -> dict:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--password", help="use one password for every demo account")
    ap.add_argument("--reset", action="store_true", help="reset accounts that already exist")
    a = ap.parse_args(argv)
    if a.password:
        security.check_password_policy(a.password)
    created, s = {}, session()
    try:
        for name, role in DEMO:
            u = s.scalar(select(User).where(User.username == name))
            if u and not a.reset:
                continue
            pw = a.password or f"Demo-{secrets.token_urlsafe(9)}1"
            if u:
                u.password_hash, u.role, u.active, u.token_version = security.hash_password(pw), role, True, u.token_version + 1
            else:
                s.add(User(username=name, password_hash=security.hash_password(pw), role=role))
            created[name] = (role, pw)
        s.commit()
    finally:
        s.close()
    if created:
        print("Demo accounts (passwords are shown only now):")
        for name, (role, pw) in created.items():
            print(f"  {name:<16} {role:<11} {pw}")
    else:
        print("Demo accounts already exist. Use --reset to issue new passwords.")
    return created


if __name__ == "__main__":
    main()
