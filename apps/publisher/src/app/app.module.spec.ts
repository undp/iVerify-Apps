import { Test } from '@nestjs/testing';

import { AppController } from './app.controller';
import { AppModule } from './app.module';
import { AppService } from './app.service';

describe('Publisher AppModule', () => {
  it('wires up its controller and services', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    expect(moduleRef.get(AppController)).toBeDefined();
    expect(moduleRef.get(AppService)).toBeDefined();
  });
});
