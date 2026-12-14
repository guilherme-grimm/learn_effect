import { Schema, Effect, Context, Layer } from "effect";
import { SecureRandom } from "effect/crypto";
import { SqlClient, SqlSchema } from "effect/sql";

export const UserId = Schema.String.check(Schema.isUUID(7)).pipe(
  Schema.brand("UserId"),
);
export type UserId = typeof UserId.Type;

export const User = Schema.Struct({
  id: UserId,
  name: Schema.String,
  email: Schema.String,
});

export type User = typeof User.Type;

export const NewUser = Schema.Struct({
  name: Schema.String,
  email: Schema.String,
});

export type NewUser = typeof NewUser.Type;

export type UserNotFound = {
  readonly _tag: "UserNotFound";
  readonly id: UserId;
};

export const userNotFound = (id: UserId): UserNotFound => ({
  _tag: "UserNotFound",
  id,
});

export type UserAlreadyExists = {
  readonly _tag: "UserAlreadyExists";
  readonly email: string;
};

export const userAlreadyExists = (email: string): UserAlreadyExists => ({
  _tag: "UserAlreadyExists",
  email,
});

export type UsersRepo = {
  readonly list: () => Effect.Effect<ReadonlyArray<User>>;
  readonly get: (id: UserId) => Effect.Effect<User, UserNotFound>;
  readonly create: (u: NewUser) => Effect.Effect<User, UserAlreadyExists>;
};

export const Users = Context.Service<UsersRepo>("app/Users");

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const random = yield* SecureRandom.SecureRandom;

  const list = SqlSchema.findAll({
    Request: Schema.Void,
    Result: User,
    execute: () => sql`SELECT * FROM users ORDER BY id`,
  });

  const byId = SqlSchema.findOne({
    Request: UserId,
    Result: User,
    execute: (id) => sql`SELECT * FROM users WHERE id = ${id}`,
  });

  const insert = SqlSchema.findOne({
    Request: User,
    Result: User,
    execute: (u) => sql`INSERT INTO users ${sql.insert(u)} RETURNING *`,
  });

  return Users.of({
    list: () => list(undefined).pipe(Effect.orDie),
    get: (id) =>
      byId(id).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          Effect.fail(userNotFound(id)),
        ),
        Effect.catchTag(["SqlError", "SchemaError"], Effect.die),
      ),
    create: (u) =>
      random.uuidV7().pipe(
        Effect.map((id) => ({ ...u, id: UserId.make(id) })),
        Effect.flatMap(insert),
        Effect.catchReason("SqlError", "UniqueViolation", () =>
          Effect.fail(userAlreadyExists(u.email)),
        ),
        Effect.catchTag(
          ["SqlError", "SchemaError", "NoSuchElementError"],
          Effect.die,
        ),
      ),
  });
});

export const UsersLive = Layer.effect(Users, make).pipe(
  Layer.provide(SecureRandom.layerWebCrypto),
);
