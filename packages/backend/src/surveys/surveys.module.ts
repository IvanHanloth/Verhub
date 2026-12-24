import { Module } from "@nestjs/common"

import { AuthModule } from "../auth/auth.module"
import { EventsModule } from "../events/events.module"
import { GeoModule } from "../geo/geo.module"
import { SurveysPublicController } from "./surveys-public.controller"
import { SurveysPublicService } from "./surveys-public.service"
import { SurveysResultsService } from "./surveys-results.service"
import { SurveysController } from "./surveys.controller"
import { SurveysService } from "./surveys.service"

@Module({
  imports: [AuthModule, EventsModule, GeoModule],
  controllers: [SurveysController, SurveysPublicController],
  providers: [SurveysService, SurveysResultsService, SurveysPublicService],
})
export class SurveysModule {}
