import { Config, Effect, Layer, Schema } from "effect";
import { NewUser, UserId, Users, UsersLive } from "./users";
import { HttpRouter, HttpServerResponse, HttpServerRequest } from "effect/http";
import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { DbLive } from "./db";

const IdParams = Schema.Struct({ id: UserId });

const Routes = HttpRouter.addAll([
  HttpRouter.route(
    "GET",
    "/users",
    Effect.gen(function* () {
      const users = yield* Users;
      return HttpServerResponse.jsonUnsafe(yield* users.list());
    }),
  ),
  HttpRouter.route(
    "GET",
    "/users/:id",
    Effect.gen(function* () {
      const users = yield* Users;
      const { id } = yield* HttpRouter.schemaPathParams(IdParams);
      return HttpServerResponse.jsonUnsafe(yield* users.get(id));
    }).pipe(
      Effect.catchTags({
        UserNotFound: () =>
          HttpServerResponse.json({ error: "not found" }, { status: 404 }),
        SchemaError: () =>
          HttpServerResponse.json({ error: "bad id" }, { status: 400 }),
      }),
    ),
  ),
  HttpRouter.route(
    "POST",
    "/users",
    Effect.gen(function* () {
      const users = yield* Users;
      const body = yield* HttpServerRequest.schemaBodyJson(NewUser);
      return HttpServerResponse.jsonUnsafe(yield* users.create(body), {
        status: 201,
      });
    }).pipe(
      Effect.catchTags({
        SchemaError: () =>
          HttpServerResponse.json({ error: "bad body" }, { status: 400 }),
        UserAlreadyExists: () =>
          HttpServerResponse.json({ error: "bad body" }, { status: 409 }),
      }),
    ),
  ),
]);

const ServerLive = BunHttpServer.layerConfig({
  port: Config.Port("PORT").pipe(Config.withDefault(3000)),
});

const App = HttpRouter.serve(Routes).pipe(
  Layer.provide(UsersLive),
  Layer.provide(DbLive),
  Layer.provide(ServerLive),
);

Layer.launch(App).pipe(BunRuntime.runMain);
