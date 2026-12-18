import { RedisModule } from '@nestjs-modules/ioredis';
import { Global, Module } from '@nestjs/common';

import { NestJSRxJSRedisService } from './nestjs-rxjs-redis-service/nestjs-rxjs-redis.service';

import type { RedisModuleAsyncOptions } from '@nestjs-modules/ioredis';
import type { DynamicModule } from '@nestjs/common';

@Global()
@Module({
    providers: [NestJSRxJSRedisService],
    exports: [NestJSRxJSRedisService],
})
export class NestJSRxJSRedisCoreModule {
    static forRootAsync(options: RedisModuleAsyncOptions): DynamicModule {
        return {
            module: NestJSRxJSRedisCoreModule,
            imports: [RedisModule.forRootAsync(options)],
            exports: [NestJSRxJSRedisService],
        };
    }
}
