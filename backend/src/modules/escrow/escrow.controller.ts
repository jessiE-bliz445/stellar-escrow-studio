import {
  Controller, Get, Post, Body, Param, Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { EscrowService, CreateEscrowDto } from './escrow.service';

@ApiTags('escrows')
@Controller('escrows')
export class EscrowController {
  constructor(private readonly escrowService: EscrowService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get platform-wide escrow statistics' })
  getStats() {
    return this.escrowService.getStats();
  }

  @Get()
  @ApiOperation({ summary: 'List escrows, optionally filtered by address' })
  @ApiQuery({ name: 'depositor', required: false })
  @ApiQuery({ name: 'beneficiary', required: false })
  findAll(
    @Query('depositor') depositor?: string,
    @Query('beneficiary') beneficiary?: string,
  ) {
    return this.escrowService.findAll(depositor, beneficiary);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single escrow by DB id' })
  findOne(@Param('id') id: string) {
    return this.escrowService.findOne(id);
  }

  @Get('contract/:contractId')
  @ApiOperation({ summary: 'Get escrow by on-chain contract address' })
  findByContract(@Param('contractId') contractId: string) {
    return this.escrowService.findByContract(contractId);
  }

  @Post('build-tx')
  @ApiOperation({ summary: 'Build unsigned create-escrow XDR for Freighter to sign' })
  buildCreateEscrowTx(@Body() dto: CreateEscrowDto) {
    return this.escrowService.buildCreateEscrowTx(dto);
  }

  @Post('record')
  @ApiOperation({ summary: 'Record a confirmed on-chain escrow in the DB' })
  recordEscrow(
    @Body() body: { contractId: string; txHash: string; dto: CreateEscrowDto },
  ) {
    return this.escrowService.recordEscrow(
      body.contractId,
      body.dto,
      body.txHash,
    );
  }

  @Post(':contractId/milestone/:milestoneId/status')
  @ApiOperation({ summary: 'Update milestone status after on-chain event' })
  updateMilestone(
    @Param('contractId') contractId: string,
    @Param('milestoneId') milestoneId: string,
    @Body('status') status: string,
  ) {
    return this.escrowService.updateMilestoneStatus(
      contractId,
      parseInt(milestoneId),
      status,
    );
  }
}
