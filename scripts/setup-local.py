from pathlib import Path
import secrets
root = Path(__file__).resolve().parents[1]
path = root / '.env'
if path.exists():
    print('Local .env already exists; left unchanged.')
else:
    content = (root / '.env.example').read_text()
    content = content.replace('BOOTSTRAP_ADMIN_PASSWORD=change-me-before-use', 'BOOTSTRAP_ADMIN_PASSWORD=' + secrets.token_urlsafe(24))
    content = content.replace('POSTGRES_PASSWORD=obp_dev_password', 'POSTGRES_PASSWORD=' + secrets.token_urlsafe(24))
    path.write_text(content)
    path.chmod(0o600)
    print('Created .env with isolated local credentials. Open it locally for the bootstrap login.')
