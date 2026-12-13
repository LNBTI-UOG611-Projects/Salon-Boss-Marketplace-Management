import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type {
  DeliveryLocationUpdatedEvent,
  DeliveryTrackingStartedEvent,
  DeliveryTrackingStoppedEvent,
} from '@bossone/shared';

export type DeliveryEvent =
  | { type: 'locationUpdated'; payload: DeliveryLocationUpdatedEvent }
  | { type: 'trackingStarted'; payload: DeliveryTrackingStartedEvent }
  | { type: 'trackingStopped'; payload: DeliveryTrackingStoppedEvent };

/**
 * One-way channel from the tracking service to the Socket.IO gateway.
 *
 * It exists so the service never imports the gateway and the gateway never imports
 * the service's write paths: no circular dependency, and the REST endpoints keep
 * working identically if the gateway is ever disabled.
 */
@Injectable()
export class DeliveryEventsService {
  private readonly subject = new Subject<DeliveryEvent>();

  readonly stream = this.subject.asObservable();

  emit(event: DeliveryEvent): void {
    this.subject.next(event);
  }
}
