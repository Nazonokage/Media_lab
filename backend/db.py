import os

import click
import pymysql
from werkzeug.security import generate_password_hash


def connect():
    return pymysql.connect(
        host="localhost",
        unix_socket=os.environ.get("DB_SOCKET", "/run/mariadbd/mysqld.sock"),
        user="medialab",
        password=os.environ["DB_PASSWORD"],
        database="medialab",
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True,
    )


@click.command("create-admin")
@click.option("--username", prompt=True)
@click.password_option()
def create_admin(username, password):
    if len(password) < 8:
        raise click.ClickException("Use at least 8 characters")
    connection = connect()
    try:
        with connection.cursor() as cursor:
            # %s keeps user input separate from the SQL (stops SQL injection)
            cursor.execute(
                "INSERT INTO users (username, password_hash, role) VALUES (%s, %s, 'admin')",
                (username, generate_password_hash(password)),
            )
    except pymysql.err.IntegrityError:
        raise click.ClickException("That username already exists")
    finally:
        connection.close()
    click.echo(f"Admin '{username}' created")
