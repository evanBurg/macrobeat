import React from "react";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { IoHandLeft } from "react-icons/io5";
import "./People.css";

const Removed = () => (
  <div className="pp-removed" role="alertdialog" aria-label="Removed by the host">
    <IoHandLeft className="pp-removed-icon" />
    <Header>You've been removed by the host</Header>
    <Text>You can't join this party right now. Ask the host if you think that's a mistake.</Text>
    <Button onClick={() => window.location.reload()}>Try again</Button>
  </div>
);

export default Removed;
