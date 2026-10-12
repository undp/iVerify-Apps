import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { SharedService } from '../shared/shared.service';
import { WpPublisherService } from '../wp-publisher/wp-publisher.service';

@Injectable()
export class AppService {
  itemsToBePublished$: Observable<any> = this.wpPublsher.post$;

  constructor(
    private shared: SharedService,
    private wpPublsher: WpPublisherService,
  ) {}

  publishReportById(id: string) {
    this.shared.updateReportId(id);
    return this.itemsToBePublished$;
  }

  notifySubscribers() {
     return  this.wpPublsher.sendSubscribesEmail$;
  }
}
