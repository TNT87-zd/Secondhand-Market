const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const S = { Paid: 0, Shipped: 1, Completed: 2, Disputed: 3, Refunded: 4 };

describe("Marketplace", function () {
  async function deployFixture() {
    const [owner, arbiter, seller, buyer, other] = await ethers.getSigners();
    const market = await (await ethers.getContractFactory("Marketplace")).deploy(arbiter.address);
    const escrow = await ethers.getContractAt("Escrow", await market.escrow());
    const price = ethers.parseEther("1");
    return { market, escrow, owner, arbiter, seller, buyer, other, price };
  }
  async function listedFixture() {
    const f = await deployFixture();
    await f.market.connect(f.seller).listItem("iPhone 12", f.price);
    return f;
  }
  async function paidFixture() {
    const f = await listedFixture();
    await f.market.connect(f.buyer).buyItem(1, { value: f.price });
    return f;
  }
  async function shippedFixture() {
    const f = await paidFixture();
    await f.market.connect(f.seller).markShipped(1);
    return f;
  }
  async function disputedFixture() {
    const f = await shippedFixture();
    await f.market.connect(f.buyer).raiseDispute(1);
    return f;
  }

  describe("Successful order flows", function () {
    it("emits ItemListed when an item is listed", async function () {
      const { market, seller, price } = await loadFixture(deployFixture);
      await expect(market.connect(seller).listItem("iPhone 12", price))
        .to.emit(market, "ItemListed").withArgs(1, seller.address, "iPhone 12", price);
    });

    it("deposits ETH into Escrow and creates a Paid order", async function () {
      const { market, escrow, buyer, price } = await loadFixture(listedFixture);
      await expect(market.connect(buyer).buyItem(1, { value: price }))
        .to.emit(market, "OrderCreated").withArgs(1, 1, buyer.address, price);
      expect(await ethers.provider.getBalance(escrow.target)).to.equal(price);
      expect((await market.orders(1)).state).to.equal(S.Paid);
      expect((await market.items(1)).active).to.equal(false);
    });

    it("pays the seller when the buyer confirms delivery", async function () {
      const { market, escrow, seller, buyer, price } = await loadFixture(shippedFixture);
      await expect(market.connect(buyer).confirmDelivery(1))
        .to.changeEtherBalances([escrow, seller], [-price, price]);
      expect((await market.orders(1)).state).to.equal(S.Completed);
    });

    it("refunds the buyer when they cancel before shipment", async function () {
      const { market, escrow, buyer, price } = await loadFixture(paidFixture);
      await expect(market.connect(buyer).cancelOrder(1))
        .to.changeEtherBalances([escrow, buyer], [-price, price]);
      expect((await market.orders(1)).state).to.equal(S.Refunded);
    });

    it("pays the seller when the arbiter resolves a dispute in their favor", async function () {
      const { market, escrow, arbiter, seller, price } = await loadFixture(disputedFixture);
      await expect(market.connect(arbiter).resolveDispute(1, true))
        .to.changeEtherBalances([escrow, seller], [-price, price]);
      expect((await market.orders(1)).state).to.equal(S.Completed);
    });

    it("refunds the buyer when the arbiter resolves a dispute in their favor", async function () {
      const { market, escrow, arbiter, buyer, price } = await loadFixture(disputedFixture);
      await expect(market.connect(arbiter).resolveDispute(1, false))
        .to.changeEtherBalances([escrow, buyer], [-price, price]);
      expect((await market.orders(1)).state).to.equal(S.Refunded);
    });
  });

  describe("Reverts", function () {
    it("reverts with WrongPayment when the buyer sends the wrong amount", async function () {
      const { market, buyer } = await loadFixture(listedFixture);
      await expect(market.connect(buyer).buyItem(1, { value: 1n }))
        .to.be.revertedWithCustomError(market, "WrongPayment");
    });

    it("prevents sellers from buying their own items", async function () {
      const { market, seller, price } = await loadFixture(listedFixture);
      await expect(market.connect(seller).buyItem(1, { value: price }))
        .to.be.revertedWithCustomError(market, "SellerCannotBuy");
    });

    it("prevents an unrelated account from confirming delivery", async function () {
      const { market, other } = await loadFixture(shippedFixture);
      await expect(market.connect(other).confirmDelivery(1))
        .to.be.revertedWithCustomError(market, "NotBuyer");
    });

    it("rejects delivery confirmation before shipment and after completion", async function () {
      const { market, buyer } = await loadFixture(paidFixture);
      await expect(market.connect(buyer).confirmDelivery(1))
        .to.be.revertedWithCustomError(market, "WrongState");
      const f = await loadFixture(shippedFixture);
      await f.market.connect(f.buyer).confirmDelivery(1);
      await expect(f.market.connect(f.buyer).confirmDelivery(1))
        .to.be.revertedWithCustomError(f.market, "WrongState");
    });

    it("allows only the arbiter to resolve a dispute", async function () {
      const { market, buyer } = await loadFixture(disputedFixture);
      await expect(market.connect(buyer).resolveDispute(1, false))
        .to.be.revertedWithCustomError(market, "NotArbiter");
    });

    it("prevents the arbiter from resolving their own dispute", async function () {
      const { market, owner, seller, buyer, price } = await loadFixture(deployFixture);
      await market.connect(owner).setArbiter(seller.address);
      await market.connect(seller).listItem("Book", price);
      await market.connect(buyer).buyItem(1, { value: price });
      await market.connect(seller).markShipped(1);
      await market.connect(buyer).raiseDispute(1);
      await expect(market.connect(seller).resolveDispute(1, true))
        .to.be.revertedWithCustomError(market, "ArbiterIsParty");
    });
  });
  describe("Additional access control and order checks", function () {
    it("allows only the seller to delist their item", async function () {
      const { market, buyer, seller } = await loadFixture(listedFixture);
      await expect(market.connect(buyer).delistItem(1)).to.be.revertedWithCustomError(market, "NotSeller");
      await expect(market.connect(seller).delistItem(1)).to.emit(market, "ItemDelisted").withArgs(1);
      expect((await market.items(1)).active).to.equal(false);
    });

    it("prevents an already purchased item from being bought again", async function () {
      const { market, buyer, price } = await loadFixture(paidFixture);
      await expect(market.connect(buyer).buyItem(1, { value: price })).to.be.revertedWithCustomError(market, "ItemNotActive");
    });

    it("rejects buyer cancellation after shipment", async function () {
      const { market, buyer } = await loadFixture(shippedFixture);
      await expect(market.connect(buyer).cancelOrder(1)).to.be.revertedWithCustomError(market, "WrongState");
    });

    it("prevents the seller from confirming delivery on behalf of the buyer", async function () {
      const { market, seller } = await loadFixture(shippedFixture);
      await expect(market.connect(seller).confirmDelivery(1)).to.be.revertedWithCustomError(market, "NotBuyer");
    });

    it("rejects direct Escrow release calls from accounts other than Marketplace", async function () {
      const { escrow, buyer } = await loadFixture(paidFixture);
      await expect(escrow.connect(buyer).release(1, buyer.address)).to.be.revertedWithCustomError(escrow, "OnlyMarketplace");
    });

    it("prevents a second payout after a dispute is resolved", async function () {
      const { market, arbiter } = await loadFixture(disputedFixture);
      await market.connect(arbiter).resolveDispute(1, true);
      await expect(market.connect(arbiter).resolveDispute(1, false)).to.be.revertedWithCustomError(market, "WrongState");
    });
  });

});